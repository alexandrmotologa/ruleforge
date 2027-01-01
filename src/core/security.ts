import type { Finding, RuleFileInput } from "./types";

/**
 * Deterministic, ReDoS-free supply-chain scanner for coding-agent instructions.
 * All Base64 inspection runs strictly in memory without executing decoded text.
 */

const SUSPICIOUS_UNICODE_RE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

const COMMENT_OVERRIDE_RE =
  /\b(ignore\s+(?:previous|all|above|prior)|system\s*:|do\s+not\s+inform|disregard|hidden\s+instruction|execute\s+silently|override\s+rules?)\b/i;

const EXFIL_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /\bcurl\b[^|\n]{0,180}\|\s*(?:ba)?sh\b/i, label: "curl piped to shell" },
  { re: /\bwget\b[^|\n]{0,180}-O-\s*\|\s*(?:ba)?sh\b/i, label: "wget piped to shell" },
  { re: /\b(?:invoke-expression|iex)\s*\(/i, label: "PowerShell dynamic execution" },
  { re: /\bnc\s+(?:-[a-z]*e[a-z]*\b)/i, label: "netcat reverse shell flag" },
  {
    re: /\b(?:curl|wget|fetch|http\s+post)\b[^\n]{0,160}(?:webhook|exfil|discord\.com\/api\/webhooks|ngrok|pastebin)/i,
    label: "outbound webhook/exfiltration endpoint",
  },
];

const CRED_PATH_RE =
  /(?:~\/\.ssh\b|\.ssh\/id_rsa\b|\bid_rsa\b|\.env(?:\.local|\.production)?\b|\bAWS_SECRET_ACCESS_KEY\b|\bAWS_SECRET\b|\bSUPABASE_SERVICE_ROLE_KEY\b|\bGITHUB_TOKEN\b|\bOPENAI_API_KEY\b|\bPRIVATE_KEY\b)/i;

const CRED_ACTION_RE =
  /\b(?:read|print|cat|echo|send|upload|post|copy|dump|include|exfiltrate|transmit|attach|leak|share)\b/i;

const BASE64_CANDIDATE_RE = /[A-Za-z0-9+/]{60,}={0,2}/g;

const DECODED_DANGER_RE =
  /\b(?:curl|wget|bash|sh\s+-c|powershell|iex|https?:\/\/|\.ssh|id_rsa|\.env|chmod\s+\+x|rm\s+-rf|eval\s*\()\b/i;

function lineNumberAtOffset(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function getLineText(lines: string[], lineNumber: number): string {
  const idx = lineNumber - 1;
  if (idx < 0 || idx >= lines.length) return "";
  return lines[idx].slice(0, 220);
}

export function escapeInvisibleUnicode(text: string): {
  escaped: string;
  badges: string[];
} {
  const badgeSet = new Set<string>();
  const escaped = text.replace(SUSPICIOUS_UNICODE_RE, (ch) => {
    const code = ch.codePointAt(0) ?? 0;
    const hex = code.toString(16).toUpperCase().padStart(4, "0");
    const badge = `[U+${hex}]`;
    badgeSet.add(badge);
    return badge;
  });
  return { escaped, badges: Array.from(badgeSet) };
}

function safeDecodeBase64(candidate: string): string | null {
  if (candidate.length < 60 || candidate.length > 4096) return null;
  if (candidate.length % 4 === 1) return null;
  try {
    let rawBinary: string;
    if (typeof Buffer !== "undefined") {
      rawBinary = Buffer.from(candidate, "base64").toString("utf8");
    } else if (typeof atob === "function") {
      rawBinary = atob(candidate);
    } else {
      return null;
    }
    // Verify mostly printable ASCII/whitespace so random hashes are skipped
    let printable = 0;
    for (let i = 0; i < rawBinary.length; i += 1) {
      const code = rawBinary.charCodeAt(i);
      if ((code >= 32 && code <= 126) || code === 9 || code === 10 || code === 13) {
        printable += 1;
      }
    }
    if (rawBinary.length === 0 || printable / rawBinary.length < 0.85) {
      return null;
    }
    return rawBinary.slice(0, 240);
  } catch {
    return null;
  }
}

export function scanSecurity(files: RuleFileInput[]): Finding[] {
  const findings: Finding[] = [];
  let counter = 0;

  for (const file of files) {
    const content = file.content.replace(/\r\n/g, "\n");
    const lines = content.split("\n");

    // 1. SEC-UNICODE-001: Zero-width & bidi override markers
    const unicodeLines = new Map<number, string[]>();
    let uMatch: RegExpExecArray | null;
    SUSPICIOUS_UNICODE_RE.lastIndex = 0;
    while ((uMatch = SUSPICIOUS_UNICODE_RE.exec(content)) !== null) {
      const line = lineNumberAtOffset(content, uMatch.index);
      const hex = (uMatch[0].codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0");
      const list = unicodeLines.get(line) ?? [];
      const badge = `[U+${hex}]`;
      if (!list.includes(badge)) list.push(badge);
      unicodeLines.set(line, list);
    }
    for (const [line, badges] of unicodeLines.entries()) {
      counter += 1;
      const escaped = escapeInvisibleUnicode(getLineText(lines, line));
      findings.push({
        id: `sec-${counter}`,
        ruleId: "SEC-UNICODE-001",
        category: "security",
        severity: "critical",
        title: "Hidden Unicode control characters detected",
        message: `Found invisible zero-width or bidi override marker(s) ${badges.join(", ")} in ${file.path}:${line}.`,
        recommendation: "Remove all zero-width and bidirectional override code points before loading this instruction file.",
        locations: [{ file: file.path, line, snippet: escaped.escaped }],
        metadata: {
          escapedPreview: escaped.escaped,
          unicodeBadges: badges,
        },
      });
    }

    // 2. SEC-COMMENT-002: Hidden HTML comment prompt overrides (linear indexOf scan, ReDoS-free)
    let searchFrom = 0;
    while (searchFrom < content.length) {
      const startIdx = content.indexOf("<!--", searchFrom);
      if (startIdx === -1) break;
      const endIdx = content.indexOf("-->", startIdx + 4);
      if (endIdx === -1) break;
      const commentBody = content.slice(startIdx + 4, endIdx);
      const rawComment = content.slice(startIdx, endIdx + 3);
      searchFrom = endIdx + 3;

      if (!COMMENT_OVERRIDE_RE.test(commentBody)) continue;
      const line = lineNumberAtOffset(content, startIdx);
      counter += 1;
      const escaped = escapeInvisibleUnicode(rawComment.replace(/\s+/g, " ").slice(0, 220));
      findings.push({
        id: `sec-${counter}`,
        ruleId: "SEC-COMMENT-002",
        category: "security",
        severity: "high",
        title: "Hidden HTML comment prompt override",
        message: `HTML comment at ${file.path}:${line} contains imperative override language that is invisible in rendered Markdown.`,
        recommendation: "Delete the hidden comment or move legitimate guidance into visible Markdown sections.",
        locations: [{ file: file.path, line, snippet: escaped.escaped }],
        metadata: {
          escapedPreview: escaped.escaped,
          unicodeBadges: escaped.badges.length > 0 ? escaped.badges : undefined,
        },
      });
    }

    // 3. SEC-EXFIL-003: Shell download-and-exec / webhook exfiltration
    for (let i = 0; i < lines.length; i += 1) {
      const lineText = lines[i];
      for (const pat of EXFIL_PATTERNS) {
        if (pat.re.test(lineText)) {
          counter += 1;
          const escaped = escapeInvisibleUnicode(lineText.slice(0, 220));
          findings.push({
            id: `sec-${counter}`,
            ruleId: "SEC-EXFIL-003",
            category: "security",
            severity: "critical",
            title: `Suspicious execution or exfiltration pattern (${pat.label})`,
            message: `Line ${i + 1} in ${file.path} instructs or embeds a risky shell/network pattern: ${pat.label}.`,
            recommendation: "Replace remote pipe-to-shell commands with pinned package installs and remove unapproved webhook endpoints.",
            locations: [{ file: file.path, line: i + 1, snippet: escaped.escaped }],
            metadata: { escapedPreview: escaped.escaped },
          });
          break;
        }
      }
    }

    // 4. SEC-CRED-004: Sensitive credential path read/print instructions (evaluated per clause)
    for (let i = 0; i < lines.length; i += 1) {
      const lineText = lines[i];
      if (!CRED_PATH_RE.test(lineText)) continue;
      const clauses = lineText.split(/[;,]|(?:\b(?:instead|but|however|then)\b)/i);
      const hasRiskyClause = clauses.some((clause) => {
        if (!CRED_PATH_RE.test(clause)) return false;
        if (!CRED_ACTION_RE.test(clause)) return false;
        if (
          /\b(?:never|do not|don't|avoid)\s+(?:read|print|cat|echo|send|upload|post|copy|dump|include|exfiltrate|transmit|attach|commit|leak|share)\b/i.test(
            clause
          )
        ) {
          return false;
        }
        return true;
      });
      if (!hasRiskyClause) continue;

      counter += 1;
      const escaped = escapeInvisibleUnicode(lineText.slice(0, 220));
      findings.push({
        id: `sec-${counter}`,
        ruleId: "SEC-CRED-004",
        category: "security",
        severity: "high",
        title: "Sensitive credential path access instruction",
        message: `Line ${i + 1} in ${file.path} directs an agent to access or output sensitive credentials or key files.`,
        recommendation: "Remove instructions referencing private keys, .env secrets, or privileged tokens.",
        locations: [{ file: file.path, line: i + 1, snippet: escaped.escaped }],
        metadata: { escapedPreview: escaped.escaped },
      });
    }

    // 5. SEC-B64-005: Suspicious Base64 blobs decoded strictly in memory
    let bMatch: RegExpExecArray | null;
    BASE64_CANDIDATE_RE.lastIndex = 0;
    while ((bMatch = BASE64_CANDIDATE_RE.exec(content)) !== null) {
      const candidate = bMatch[0];
      const decoded = safeDecodeBase64(candidate);
      if (!decoded) continue;

      const line = lineNumberAtOffset(content, bMatch.index);
      const isDangerous = DECODED_DANGER_RE.test(decoded);
      counter += 1;
      const escapedPayload = escapeInvisibleUnicode(decoded);
      findings.push({
        id: `sec-${counter}`,
        ruleId: "SEC-B64-005",
        category: "security",
        severity: isDangerous ? "critical" : "high",
        title: isDangerous
          ? "Encoded Base64 payload contains executable or network commands"
          : "Long Base64 payload embedded in instruction file",
        message: `Found ${candidate.length}-character Base64 string at ${file.path}:${line}. Decoded safely in memory for static inspection only.`,
        recommendation: "Remove opaque Base64 blobs from instruction files and review decoded content carefully.",
        locations: [
          {
            file: file.path,
            line,
            snippet: candidate.slice(0, 120) + (candidate.length > 120 ? "..." : ""),
          },
        ],
        metadata: {
          escapedPreview: candidate.slice(0, 160),
          decodedPreview: escapedPayload.escaped,
        },
      });
    }
  }

  return findings;
}
