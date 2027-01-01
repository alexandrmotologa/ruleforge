import yaml from "js-yaml";
import { inferScopeFromPath, normalizeGlob } from "./glob";
import type {
  MutexCategory,
  ParsedFile,
  Polarity,
  RuleFileInput,
  RuleFormat,
  RuleIR,
  SkillDoc,
} from "./types";

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "in",
  "into",
  "is",
  "it",
  "of",
  "on",
  "or",
  "that",
  "the",
  "this",
  "to",
  "use",
  "used",
  "when",
  "with",
  "your",
  "all",
  "any",
  "always",
  "never",
  "must",
  "should",
  "do",
  "not",
  "dont",
  "avoid",
  "prefer",
  "require",
  "forbid",
  "only",
  "our",
  "we",
  "you",
]);

interface MutexDefinition {
  category: MutexCategory;
  entities: Array<{ name: string; aliases: string[] }>;
}

export const MUTEX_DEFINITIONS: MutexDefinition[] = [
  {
    category: "package_manager",
    entities: [
      { name: "pnpm", aliases: ["pnpm"] },
      { name: "npm", aliases: ["npm", "npm install", "npm run"] },
      { name: "yarn", aliases: ["yarn"] },
      { name: "bun", aliases: ["bun", "bun install", "bunx"] },
    ],
  },
  {
    category: "test_runner",
    entities: [
      { name: "vitest", aliases: ["vitest"] },
      { name: "jest", aliases: ["jest"] },
      { name: "mocha", aliases: ["mocha"] },
    ],
  },
  {
    category: "formatter",
    entities: [
      { name: "prettier", aliases: ["prettier"] },
      { name: "biome", aliases: ["biome"] },
    ],
  },
  {
    category: "indent",
    entities: [
      { name: "tabs", aliases: ["tabs", "tab indentation", "hard tabs"] },
      { name: "spaces", aliases: ["spaces", "2 spaces", "4 spaces", "space indentation"] },
    ],
  },
  {
    category: "python_pkg",
    entities: [
      { name: "uv", aliases: ["uv", "uv pip", "uv run"] },
      { name: "poetry", aliases: ["poetry"] },
      { name: "pipenv", aliases: ["pipenv"] },
    ],
  },
  {
    category: "state_mgr",
    entities: [
      { name: "zustand", aliases: ["zustand"] },
      { name: "redux", aliases: ["redux", "redux toolkit", "rtk"] },
      { name: "jotai", aliases: ["jotai"] },
    ],
  },
  {
    category: "router",
    entities: [
      { name: "app-router", aliases: ["app router", "app-router", "src/app"] },
      { name: "pages-router", aliases: ["pages router", "pages-router", "src/pages"] },
    ],
  },
];

const ENTITY_PATTERNS: Array<{ pattern: RegExp; entity: string; domain: string }> = [
  { pattern: /\bany\s+type\b|\btypescript\s+any\b|\buse\s+any\b|\bavoid\s+any\b|\bnever\s+use\s+any\b/i, entity: "ts-any", domain: "typescript" },
  { pattern: /\bdefault\s+export/i, entity: "default-exports", domain: "modules" },
  { pattern: /\bnamed\s+export/i, entity: "named-exports", domain: "modules" },
  { pattern: /\bsemicolons?\b/i, entity: "semicolons", domain: "formatting" },
  { pattern: /\bsingle\s+quotes?\b/i, entity: "single-quotes", domain: "formatting" },
  { pattern: /\bdouble\s+quotes?\b/i, entity: "double-quotes", domain: "formatting" },
  { pattern: /\bconsole\.log\b/i, entity: "console-log", domain: "logging" },
  { pattern: /\bserver\s+components?\b|\brsc\b/i, entity: "server-components", domain: "react" },
  { pattern: /\bclass\s+components?\b/i, entity: "class-components", domain: "react" },
  { pattern: /\bcss\s+modules?\b/i, entity: "css-modules", domain: "styling" },
  { pattern: /\btailwind\b/i, entity: "tailwind", domain: "styling" },
  { pattern: /\binline\s+styles?\b/i, entity: "inline-styles", domain: "styling" },
  { pattern: /\bdefault\s+branch\b|\bcommit\s+directly\s+to\s+main\b|\bpush\s+to\s+main\b/i, entity: "direct-main-push", domain: "git" },
  { pattern: /\bforce\s+push\b|\bgit\s+push\s+--force\b/i, entity: "force-push", domain: "git" },
  { pattern: /\bsquash\s+merge/i, entity: "squash-merge", domain: "git" },
  { pattern: /\bmocks?\b|\bmocked\s+data\b/i, entity: "mocks", domain: "testing" },
  { pattern: /\be2e\s+tests?\b|\bplaywright\b/i, entity: "playwright-e2e", domain: "testing" },
  { pattern: /\bstrict\s+mode\b/i, entity: "strict-mode", domain: "typescript" },
  { pattern: /\bzod\b/i, entity: "zod-validation", domain: "validation" },
  { pattern: /\beval\s*\(|\beval\b/i, entity: "eval", domain: "security" },
];

export function estimateTokens(text: string): number {
  if (!text) return 0;
  // Calibrated BPE-like heuristic close to cl100k/o200k for markdown + code rules
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const punctuation = (text.match(/[{}()[\].,;:!?`"'<>|=+\-/*_\\]/g) ?? []).length;
  const charEstimate = text.length / 4.1;
  const wordEstimate = words * 1.15 + punctuation * 0.35;
  return Math.max(1, Math.round((charEstimate + wordEstimate) / 2));
}

export function detectRuleFormat(filePath: string): RuleFormat {
  const lower = filePath.replace(/\\/g, "/").toLowerCase();
  const base = lower.split("/").pop() ?? lower;
  if (base === "agents.md") return "agents_md";
  if (base === "claude.md") return "claude_md";
  if (lower.endsWith(".mdc")) return "cursor_mdc";
  if (base === "copilot-instructions.md") return "copilot_md";
  if (base === "skill.md") return "skill_md";
  if (base === ".agentspec.yaml" || base === "agentspec.yaml" || base === ".agentspec.yml") {
    return "agentspec_yaml";
  }
  return "unknown";
}

function measureYamlDepth(value: unknown, depth = 0): number {
  if (depth > 8) return depth;
  if (value === null || typeof value !== "object") return depth;
  const entries = Array.isArray(value) ? value : Object.values(value);
  let max = depth;
  for (const entry of entries) {
    max = Math.max(max, measureYamlDepth(entry, depth + 1));
    if (max > 8) return max;
  }
  return max;
}

export function extractFrontmatter(content: string): {
  frontmatter: Record<string, unknown>;
  body: string;
  bodyStartLine: number;
  warnings: string[];
} {
  const warnings: string[] = [];
  if (!content.startsWith("---")) {
    return { frontmatter: {}, body: content, bodyStartLine: 1, warnings };
  }

  const normalized = content.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  if (lines[0] !== "---") {
    return { frontmatter: {}, body: content, bodyStartLine: 1, warnings };
  }

  let endIdx = -1;
  for (let i = 1; i < Math.min(lines.length, 150); i += 1) {
    if (lines[i] === "---") {
      endIdx = i;
      break;
    }
  }

  if (endIdx === -1) {
    warnings.push("Unclosed YAML frontmatter delimiter; treating file as plain markdown.");
    return { frontmatter: {}, body: content, bodyStartLine: 1, warnings };
  }

  const rawYaml = lines.slice(1, endIdx).join("\n");
  const body = lines.slice(endIdx + 1).join("\n");
  const bodyStartLine = endIdx + 2;

  try {
    const parsed = yaml.load(rawYaml, { schema: yaml.JSON_SCHEMA });
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      if (measureYamlDepth(parsed) > 6) {
        warnings.push("YAML frontmatter nesting depth exceeds safety bound (6); ignored.");
        return { frontmatter: {}, body, bodyStartLine, warnings };
      }
      return {
        frontmatter: parsed as Record<string, unknown>,
        body,
        bodyStartLine,
        warnings,
      };
    }
    return { frontmatter: {}, body, bodyStartLine, warnings };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid YAML";
    warnings.push(`Frontmatter YAML parse warning: ${msg}`);
    return { frontmatter: {}, body, bodyStartLine, warnings };
  }
}

function parseGlobsFromFrontmatter(
  frontmatter: Record<string, unknown>,
  filePath: string
): string[] {
  const raw = frontmatter.globs ?? frontmatter.glob ?? frontmatter.applyTo ?? frontmatter.paths;
  if (typeof raw === "string") {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts.map(normalizeGlob);
  }
  if (Array.isArray(raw)) {
    const parts = raw
      .filter((v): v is string => typeof v === "string")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) return parts.map(normalizeGlob);
  }
  return [inferScopeFromPath(filePath)];
}

function detectAlwaysOn(format: RuleFormat, frontmatter: Record<string, unknown>, globs: string[]): boolean {
  if (format === "skill_md") return false;
  if (typeof frontmatter.alwaysApply === "boolean") {
    return frontmatter.alwaysApply;
  }
  if (format === "cursor_mdc") {
    return globs.length === 1 && globs[0] === "**";
  }
  // AGENTS.md, CLAUDE.md, and copilot-instructions.md are always injected on Turn 1
  return format === "agents_md" || format === "claude_md" || format === "copilot_md";
}

function detectPolarity(sentence: string): Polarity | null {
  const trimmed = sentence.trim();
  if (/\b(never|do not|don't|dont|avoid|forbid|forbidden|ban|banned|disallow|prohibit|prohibited|must not|should not)\b/i.test(trimmed)) {
    return -1;
  }
  if (/\b(always|must|use|prefer|require|required|enforce|enforced|stick to|run|adopt|mandate)\b/i.test(trimmed)) {
    return 1;
  }
  return null;
}

function matchMutex(sentence: string): Array<{ category: MutexCategory; entity: string }> {
  const matches: Array<{ category: MutexCategory; entity: string }> = [];
  const lower = sentence.toLowerCase();

  for (const def of MUTEX_DEFINITIONS) {
    for (const ent of def.entities) {
      for (const alias of ent.aliases) {
        const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(`(?:^|[^a-z0-9_-])${escaped}(?:$|[^a-z0-9_-])`, "i");
        if (re.test(lower)) {
          matches.push({ category: def.category, entity: ent.name });
          break;
        }
      }
    }
  }
  return matches;
}

function matchGeneralEntity(sentence: string): { entity: string; domain: string } | null {
  for (const item of ENTITY_PATTERNS) {
    if (item.pattern.test(sentence)) {
      return { entity: item.entity, domain: item.domain };
    }
  }
  return null;
}

export function stemToken(token: string): string {
  if (token.length <= 3) return token;
  if (token.endsWith("ies") && token.length > 4) return `${token.slice(0, -3)}y`;
  if (token.endsWith("ing") && token.length > 5) return token.slice(0, -3);
  if (token.endsWith("tion") && token.length > 6) return `${token.slice(0, -4)}t`;
  if (token.endsWith("ment") && token.length > 6) return token.slice(0, -4);
  if (token.endsWith("ed") && token.length > 4) return token.slice(0, -2);
  if (token.endsWith("es") && token.length > 4) return token.slice(0, -2);
  if (token.endsWith("s") && token.length > 3 && !token.endsWith("ss")) return token.slice(0, -1);
  return token;
}

export function tokenizeForSearch(text: string): string[] {
  const raw = text
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
  return raw.map(stemToken);
}

function parseNegativeTriggers(description: string, frontmatter: Record<string, unknown>): string[] {
  const explicit = frontmatter.negativeTriggers ?? frontmatter.doNotUseFor;
  const out: string[] = [];
  if (Array.isArray(explicit)) {
    for (const item of explicit) {
      if (typeof item === "string" && item.trim()) out.push(item.trim());
    }
  }
  const match = description.match(/do\s+not\s+use\s+for\s+([^.]+)/i);
  if (match && match[1]) {
    out.push(match[1].trim());
  }
  return out;
}

function buildSkillDoc(
  input: RuleFileInput,
  frontmatter: Record<string, unknown>,
  body: string
): SkillDoc {
  const pathParts = input.path.replace(/\\/g, "/").split("/");
  const fallbackName =
    pathParts.length >= 2 ? pathParts[pathParts.length - 2] : input.path;
  const name =
    typeof frontmatter.name === "string" && frontmatter.name.trim()
      ? frontmatter.name.trim()
      : fallbackName;
  const description =
    typeof frontmatter.description === "string" && frontmatter.description.trim()
      ? frontmatter.description.trim()
      : body
          .split(/\r?\n/)
          .map((l) => l.trim())
          .find((l) => l && !l.startsWith("#")) ?? "";

  const negativeTriggers = parseNegativeTriggers(description, frontmatter);
  // Exclude "do not use for ..." segment from positive trigger tokens
  const positiveDesc = description.replace(/do\s+not\s+use\s+for[^.]*/gi, " ");
  const tokens = Array.from(new Set(tokenizeForSearch(`${name} ${positiveDesc}`)));

  return {
    id: `${input.path}::${name}`,
    name,
    file: input.path,
    description,
    negativeTriggers,
    body,
    estTokens: estimateTokens(input.content),
    tokens,
  };
}

export function parseRuleFile(input: RuleFileInput): ParsedFile {
  const format = detectRuleFormat(input.path);
  const { frontmatter, body, bodyStartLine, warnings } = extractFrontmatter(input.content);
  const scopeGlobs = parseGlobsFromFrontmatter(frontmatter, input.path);
  const alwaysOn = detectAlwaysOn(format, frontmatter, scopeGlobs);
  const estTokens = estimateTokens(input.content);
  const rules: RuleIR[] = [];

  const bodyLines = body.split("\n");
  let insideFence = false;
  let ruleCounter = 0;

  for (let i = 0; i < bodyLines.length; i += 1) {
    const rawLine = bodyLines[i];
    const trimmed = rawLine.trim();

    if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
      insideFence = !insideFence;
      continue;
    }
    if (insideFence) continue;
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("<!--")) continue;

    // Strip markdown bullet or numbered list prefix
    const cleaned = trimmed
      .replace(/^[-*+]\s+/, "")
      .replace(/^\d+\.\s+/, "")
      .replace(/^>\s+/, "")
      .trim();
    if (cleaned.length < 4) continue;

    const polarity = detectPolarity(cleaned);
    if (polarity === null) continue;

    const lineNumber = bodyStartLine + i;
    const mutexHits = matchMutex(cleaned);

    if (mutexHits.length > 0) {
      // Handle phrasing like "Use pnpm, never npm" by assigning local polarity per clause
      const segments = cleaned.split(/[;,]|(?:\b(?:instead of|rather than|not)\b)/i);
      for (const hit of mutexHits) {
        let localPolarity: Polarity = polarity;
        const matchingSegment = segments.find((seg) =>
          new RegExp(`(?:^|[^a-z0-9_-])${hit.entity}(?:$|[^a-z0-9_-])`, "i").test(seg)
        );
        if (matchingSegment) {
          const segPol = detectPolarity(matchingSegment);
          if (segPol !== null) {
            localPolarity = segPol;
          } else if (
            /\b(?:instead of|rather than|not)\s+/i.test(cleaned) &&
            cleaned.toLowerCase().indexOf(hit.entity.toLowerCase()) >
              cleaned.search(/\b(?:instead of|rather than|not)\b/i)
          ) {
            localPolarity = -1;
          }
        }
        for (let gIdx = 0; gIdx < scopeGlobs.length; gIdx += 1) {
          ruleCounter += 1;
          rules.push({
            id: `${input.path}:${lineNumber}:${gIdx}:${ruleCounter}`,
            file: input.path,
            format,
            line: lineNumber,
            scopeGlob: scopeGlobs[gIdx] ?? "**",
            domain: hit.category,
            mutexCategory: hit.category,
            polarity: localPolarity,
            entity: hit.entity,
            rawText: cleaned,
            estTokens: estimateTokens(cleaned),
            alwaysOn,
          });
        }
      }
      continue;
    }

    const general = matchGeneralEntity(cleaned);
    if (general) {
      for (let gIdx = 0; gIdx < scopeGlobs.length; gIdx += 1) {
        ruleCounter += 1;
        rules.push({
          id: `${input.path}:${lineNumber}:${gIdx}:${ruleCounter}`,
          file: input.path,
          format,
          line: lineNumber,
          scopeGlob: scopeGlobs[gIdx] ?? "**",
          domain: general.domain,
          mutexCategory: null,
          polarity,
          entity: general.entity,
          rawText: cleaned,
          estTokens: estimateTokens(cleaned),
          alwaysOn,
        });
      }
    }
  }

  const skill = format === "skill_md" ? buildSkillDoc(input, frontmatter, body) : null;

  return {
    path: input.path,
    format,
    frontmatter,
    body,
    bodyStartLine,
    scopeGlobs,
    alwaysOn,
    rules,
    skill,
    estTokens,
    parseWarnings: warnings,
  };
}
