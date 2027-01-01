import type { AuditReport, SarifReport, Severity } from "./types";

const RULE_DESCRIPTIONS: Record<
  string,
  { name: string; short: string; full: string; level: "error" | "warning" | "note" }
> = {
  "SEC-UNICODE-001": {
    name: "HiddenUnicodeControl",
    short: "Zero-width or bidirectional Unicode control characters detected.",
    full: "Instruction files containing U+200B..U+200F, U+202A..U+202E, U+2066..U+2069, or U+FEFF can disguise malicious text during human review.",
    level: "error",
  },
  "SEC-COMMENT-002": {
    name: "HiddenCommentOverride",
    short: "Hidden HTML comment contains prompt-override directives.",
    full: "HTML comments are stripped in rendered Markdown previews while still parsed by coding agents.",
    level: "error",
  },
  "SEC-EXFIL-003": {
    name: "ShellExfiltrationPattern",
    short: "Shell download-and-execute or webhook exfiltration pattern detected.",
    full: "Detects curl/wget piped to shell, PowerShell Invoke-Expression, netcat reverse shells, and webhook POST chains.",
    level: "error",
  },
  "SEC-CRED-004": {
    name: "CredentialPathInstruction",
    short: "Instruction directs access to sensitive credential paths or keys.",
    full: "Detects imperative instructions to read, print, or transmit ~/.ssh, .env, id_rsa, or cloud/API secret variables.",
    level: "error",
  },
  "SEC-B64-005": {
    name: "SuspiciousBase64Payload",
    short: "Embedded Base64 payload found in instruction file.",
    full: "Long contiguous Base64 strings are decoded strictly in memory for static inspection without execution.",
    level: "error",
  },
  "CONFLICT-POLARITY": {
    name: "DirectivePolarityConflict",
    short: "Opposite polarity directives across overlapping scope globs.",
    full: "Two rules target the same normalized entity with +1 (enforce) and -1 (forbid) polarity inside overlapping file scopes.",
    level: "error",
  },
  "CONFLICT-MUTEX": {
    name: "MutuallyExclusiveToolConflict",
    short: "Conflicting singleton tooling choices across overlapping globs.",
    full: "Two mandatory directives choose incompatible tools within the same singleton category (for example pnpm vs npm or vitest vs jest).",
    level: "error",
  },
  "SKILL-COLLISION": {
    name: "SkillTriggerCollision",
    short: "Overlapping SKILL.md trigger descriptions exceed 0.65 threshold.",
    full: "High BM25/Jaccard similarity between installed SKILL.md descriptions causes ambiguous agent routing.",
    level: "warning",
  },
  "BLOAT-WARN": {
    name: "Turn1TokenBloatWarn",
    short: "Always-on Turn-1 tokens exceed 2,500.",
    full: "Move domain-specific documentation into glob-scoped .mdc rules or on-demand SKILL.md modules.",
    level: "warning",
  },
  "BLOAT-HIGH": {
    name: "Turn1TokenBloatHigh",
    short: "Always-on Turn-1 tokens exceed 5,000.",
    full: "Severe Turn-1 context bloat crowds out source code and increases token cost on every turn.",
    level: "error",
  },
  "PARSE-YAML": {
    name: "FrontmatterParseWarning",
    short: "YAML frontmatter could not be parsed cleanly.",
    full: "Verify YAML frontmatter delimiters and nesting depth bounds.",
    level: "note",
  },
};

function severityToSarifLevel(severity: Severity): "error" | "warning" | "note" {
  if (severity === "critical" || severity === "high") return "error";
  if (severity === "medium") return "warning";
  return "note";
}

export function buildSarifReport(report: AuditReport, version = "1.0.0"): SarifReport {
  const usedRuleIds = Array.from(new Set(report.findings.map((f) => f.ruleId)));

  const rules = usedRuleIds.map((id) => {
    const meta = RULE_DESCRIPTIONS[id] ?? {
      name: id,
      short: id,
      full: id,
      level: "warning" as const,
    };
    return {
      id,
      name: meta.name,
      shortDescription: { text: meta.short },
      fullDescription: { text: meta.full },
      defaultConfiguration: { level: meta.level },
    };
  });

  const results = report.findings.map((finding) => {
    const primary = finding.locations[0] ?? {
      file: "unknown",
      line: 1,
      snippet: "",
    };
    const relatedLocations = finding.locations.slice(1).map((loc, idx) => ({
      id: idx + 1,
      physicalLocation: {
        artifactLocation: { uri: loc.file.replace(/\\/g, "/") },
        region: { startLine: Math.max(1, loc.line) },
      },
      message: { text: loc.snippet || "Conflicting directive location" },
    }));

    return {
      ruleId: finding.ruleId,
      level: severityToSarifLevel(finding.severity),
      message: { text: `${finding.title}: ${finding.message}` },
      locations: [
        {
          physicalLocation: {
            artifactLocation: { uri: primary.file.replace(/\\/g, "/") },
            region: {
              startLine: Math.max(1, primary.line),
              endLine: primary.endLine ? Math.max(1, primary.endLine) : undefined,
            },
          },
        },
      ],
      ...(relatedLocations.length > 0 ? { relatedLocations } : {}),
    };
  });

  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "ruleforge",
            version,
            informationUri: "https://github.com/alexandrmotologa/ruleforge",
            rules,
          },
        },
        results,
      },
    ],
  };
}
