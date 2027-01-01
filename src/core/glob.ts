/**
 * Deterministic, ReDoS-free glob normalization and conservative overlap checker.
 * Two globs overlap if there exists a plausible repository file path matched by both.
 */

export function normalizeGlob(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/\/+/g, "/");
  if (!cleaned || cleaned === "." || cleaned === "*" || cleaned === "**") {
    return "**";
  }
  if (cleaned.endsWith("/")) {
    return `${cleaned}**`;
  }
  return cleaned;
}

export function inferScopeFromPath(filePath: string): string {
  const normalized = filePath.replace(/\\/g, "/").replace(/^\.\//, "");
  const parts = normalized.split("/");
  if (parts.length <= 1) return "**";

  const lower = normalized.toLowerCase();
  if (lower.startsWith(".github/")) return "**";
  if (lower.startsWith(".cursor/rules/")) return "**";

  parts.pop(); // remove filename
  if (parts.length === 0) return "**";
  return `${parts.join("/")}/**`;
}

function expandSimpleBraces(pattern: string): string[] {
  const start = pattern.indexOf("{");
  if (start === -1) return [pattern];
  const end = pattern.indexOf("}", start + 1);
  if (end === -1) return [pattern];

  const prefix = pattern.slice(0, start);
  const body = pattern.slice(start + 1, end);
  const suffix = pattern.slice(end + 1);
  const options = body.split(",").map((s) => s.trim()).filter(Boolean);
  if (options.length === 0) return [pattern];

  const out: string[] = [];
  for (const opt of options.slice(0, 8)) {
    for (const nested of expandSimpleBraces(`${prefix}${opt}${suffix}`)) {
      out.push(nested);
      if (out.length >= 16) return out;
    }
  }
  return out;
}

function segmentsOverlap(segA: string, segB: string): boolean {
  if (segA === "*" || segB === "*" || segA === segB) return true;
  if (segA.startsWith("*.") && segB.startsWith("*.")) {
    return segA === segB;
  }
  // Linear wildcard matching for single-segment literals vs * or ?
  const regexA = segmentToRegex(segA);
  const regexB = segmentToRegex(segB);
  if (regexA.test(segB.replace(/\*/g, "x").replace(/\?/g, "x"))) return true;
  if (regexB.test(segA.replace(/\*/g, "x").replace(/\?/g, "x"))) return true;
  if (segA.includes("*") && segB.includes("*")) {
    const extA = segA.includes(".") ? segA.slice(segA.lastIndexOf(".")) : "";
    const extB = segB.includes(".") ? segB.slice(segB.lastIndexOf(".")) : "";
    if (extA && extB && !extA.includes("*") && !extB.includes("*")) {
      return extA === extB;
    }
    return true;
  }
  return false;
}

function segmentToRegex(seg: string): RegExp {
  let expr = "^";
  for (let i = 0; i < seg.length; i += 1) {
    const ch = seg[i];
    if (ch === "*") {
      expr += "[^/]*";
    } else if (ch === "?") {
      expr += "[^/]";
    } else {
      expr += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  expr += "$";
  return new RegExp(expr, "i");
}

function singleGlobOverlap(a: string, b: string): boolean {
  const normA = normalizeGlob(a);
  const normB = normalizeGlob(b);
  if (normA === "**" || normB === "**" || normA === normB) return true;

  const segsA = normA.split("/");
  const segsB = normB.split("/");

  // Memoized DP to guarantee O(lenA * lenB) linear-safe runtime
  const m = segsA.length;
  const n = segsB.length;
  const memo = new Int8Array((m + 1) * (n + 1));

  function dp(i: number, j: number): boolean {
    if (i === m && j === n) return true;
    if (i === m) return segsB[j] === "**" && dp(i, j + 1);
    if (j === n) return segsA[i] === "**" && dp(i + 1, j);

    const key = i * (n + 1) + j;
    if (memo[key] !== 0) return memo[key] === 1;

    const sa = segsA[i];
    const sb = segsB[j];
    let result = false;

    if (sa === "**") {
      result = dp(i + 1, j) || dp(i, j + 1);
    } else if (sb === "**") {
      result = dp(i, j + 1) || dp(i + 1, j);
    } else if (segmentsOverlap(sa, sb)) {
      result = dp(i + 1, j + 1);
    }

    memo[key] = result ? 1 : -1;
    return result;
  }

  return dp(0, 0);
}

export function globOverlap(globA: string, globB: string): boolean {
  const expA = expandSimpleBraces(normalizeGlob(globA));
  const expB = expandSimpleBraces(normalizeGlob(globB));
  for (const a of expA) {
    for (const b of expB) {
      if (singleGlobOverlap(a, b)) return true;
    }
  }
  return false;
}
