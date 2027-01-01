import { globOverlap } from "./glob";
import { estimateTokens, parseRuleFile } from "./parser";
import { scanSecurity } from "./security";
import { evaluateSkillCollisions } from "./skills";
import {
  BUNDLE_LIMITS,
  type AuditReport,
  type BloatSection,
  type Finding,
  type ParsedFile,
  type RuleFileInput,
  type RuleIR,
  type SkillDoc,
  type TokenProfile,
} from "./types";

function detectContradictions(rules: RuleIR[]): Finding[] {
  const conflicts: Finding[] = [];
  const seenPairs = new Set<string>();
  let counter = 0;

  for (let i = 0; i < rules.length; i += 1) {
    const a = rules[i];
    for (let j = i + 1; j < rules.length; j += 1) {
      const b = rules[j];
      if (!globOverlap(a.scopeGlob, b.scopeGlob)) continue;

      // Skip identical line self-comparisons
      if (a.file === b.file && a.line === b.line && a.entity === b.entity) continue;

      const pairKey = [
        `${a.file}:${a.line}:${a.entity}`,
        `${b.file}:${b.line}:${b.entity}`,
      ]
        .sort()
        .join("|");
      if (seenPairs.has(pairKey)) continue;

      // 1. Direct Polarity Collision
      if (a.entity === b.entity && a.polarity !== b.polarity) {
        seenPairs.add(pairKey);
        counter += 1;
        conflicts.push({
          id: `conflict-${counter}`,
          ruleId: "CONFLICT-POLARITY",
          category: "contradiction",
          severity: "high",
          title: `Contradictory polarity for "${a.entity}"`,
          message: `${a.file}:${a.line} (${a.polarity > 0 ? "enforce" : "forbid"}) conflicts with ${b.file}:${b.line} (${b.polarity > 0 ? "enforce" : "forbid"}) across overlapping scopes (${a.scopeGlob} vs ${b.scopeGlob}).`,
          recommendation: `Align both directives on "${a.entity}" or narrow their frontmatter globs so scopes do not overlap.`,
          locations: [
            { file: a.file, line: a.line, snippet: a.rawText },
            { file: b.file, line: b.line, snippet: b.rawText },
          ],
          metadata: {
            category: a.domain,
            pair: [a.entity, b.entity],
          },
        });
        continue;
      }

      // 2. Mutually Exclusive Tooling Collision
      if (
        a.mutexCategory &&
        b.mutexCategory &&
        a.mutexCategory === b.mutexCategory &&
        a.entity !== b.entity &&
        a.polarity === 1 &&
        b.polarity === 1
      ) {
        seenPairs.add(pairKey);
        counter += 1;
        conflicts.push({
          id: `conflict-${counter}`,
          ruleId: "CONFLICT-MUTEX",
          category: "contradiction",
          severity: "high",
          title: `Mutually exclusive ${a.mutexCategory.replace(/_/g, " ")}: ${a.entity} vs ${b.entity}`,
          message: `${a.file}:${a.line} mandates "${a.entity}" while ${b.file}:${b.line} mandates "${b.entity}" across overlapping scopes (${a.scopeGlob} vs ${b.scopeGlob}).`,
          recommendation: `Pick a single canonical tool for ${a.mutexCategory.replace(/_/g, " ")} in .agentspec.yaml and recompile all targets.`,
          locations: [
            { file: a.file, line: a.line, snippet: a.rawText },
            { file: b.file, line: b.line, snippet: b.rawText },
          ],
          metadata: {
            category: a.mutexCategory,
            pair: [a.entity, b.entity],
          },
        });
      }
    }
  }

  return conflicts;
}

function profileTokens(parsedFiles: ParsedFile[]): {
  tokenProfile: TokenProfile;
  bloatFindings: Finding[];
} {
  let totalTokens = 0;
  let alwaysOnTokens = 0;
  let lazyTokens = 0;
  let onDemandSkillTokens = 0;
  const byFile: TokenProfile["byFile"] = [];
  const bloatSections: BloatSection[] = [];

  for (const file of parsedFiles) {
    totalTokens += file.estTokens;
    if (file.format === "skill_md") {
      onDemandSkillTokens += file.estTokens;
    } else if (file.alwaysOn) {
      alwaysOnTokens += file.estTokens;
    } else {
      lazyTokens += file.estTokens;
    }

    byFile.push({
      file: file.path,
      format: file.format,
      tokens: file.estTokens,
      alwaysOn: file.alwaysOn,
    });

    if (file.alwaysOn) {
      const lines = file.body.split("\n");
      let currentHeading = "Top-level instructions";
      let sectionStart = file.bodyStartLine;
      let buffer: string[] = [];

      const flushSection = () => {
        const text = buffer.join("\n").trim();
        const tokens = estimateTokens(text);
        if (tokens >= 450) {
          const isSkillCandidate =
            /\b(migration|postgres|sql|deploy|docker|ci\/cd|kubernetes|security|checklist|storybook|playwright|database)\b/i.test(
              currentHeading
            );
          bloatSections.push({
            file: file.path,
            heading: currentHeading,
            startLine: sectionStart,
            estTokens: tokens,
            suggestion: isSkillCandidate
              ? "Move into an on-demand SKILL.md module loaded only when relevant."
              : "Move into a glob-scoped .cursor/rules/*.mdc rule to avoid Turn-1 injection.",
          });
        }
      };

      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        if (/^#{1,3}\s+/.test(line)) {
          flushSection();
          currentHeading = line.replace(/^#{1,3}\s+/, "").trim();
          sectionStart = file.bodyStartLine + i;
          buffer = [line];
        } else {
          buffer.push(line);
        }
      }
      flushSection();
    }
  }

  bloatSections.sort((a, b) => b.estTokens - a.estTokens);

  const estimatedSavingsTokens = bloatSections.reduce(
    (sum, s) => sum + Math.round(s.estTokens * 0.85),
    0
  );
  const cappedSavings = Math.min(alwaysOnTokens, estimatedSavingsTokens);
  const estimatedSavingsPct =
    alwaysOnTokens > 0
      ? Math.round((cappedSavings / alwaysOnTokens) * 100)
      : 0;

  const bloatFindings: Finding[] = [];
  if (alwaysOnTokens > BUNDLE_LIMITS.bloatHighTokens) {
    const topTarget = bloatSections[0] ?? {
      file: byFile.find((f) => f.alwaysOn)?.file ?? "AGENTS.md",
      startLine: 1,
      heading: "Global instructions",
      estTokens: alwaysOnTokens,
    };
    bloatFindings.push({
      id: "bloat-high",
      ruleId: "BLOAT-HIGH",
      category: "token_bloat",
      severity: "high",
      title: `Severe Turn-1 context bloat (${alwaysOnTokens.toLocaleString()} always-on tokens)`,
      message: `Always-on instruction files inject ${alwaysOnTokens.toLocaleString()} tokens on every turn, exceeding the ${BUNDLE_LIMITS.bloatHighTokens.toLocaleString()}-token ceiling.`,
      recommendation: `Promote verbose sections (starting with "${topTarget.heading}" at ~${topTarget.estTokens.toLocaleString()} tokens) into glob-scoped .mdc rules or on-demand SKILL.md modules.`,
      locations: [
        {
          file: topTarget.file,
          line: topTarget.startLine,
          snippet: `${topTarget.heading} (~${topTarget.estTokens} tokens)`,
        },
      ],
      metadata: { tokenCount: alwaysOnTokens },
    });
  } else if (alwaysOnTokens > BUNDLE_LIMITS.bloatWarnTokens) {
    const topTarget = bloatSections[0] ?? {
      file: byFile.find((f) => f.alwaysOn)?.file ?? "AGENTS.md",
      startLine: 1,
      heading: "Global instructions",
      estTokens: alwaysOnTokens,
    };
    bloatFindings.push({
      id: "bloat-warn",
      ruleId: "BLOAT-WARN",
      category: "token_bloat",
      severity: "medium",
      title: `Elevated Turn-1 token budget (${alwaysOnTokens.toLocaleString()} always-on tokens)`,
      message: `Always-on instruction files exceed the recommended ${BUNDLE_LIMITS.bloatWarnTokens.toLocaleString()}-token Turn-1 budget.`,
      recommendation: `Extract domain manuals such as "${topTarget.heading}" into lazy-loaded SKILL.md or scoped .mdc files.`,
      locations: [
        {
          file: topTarget.file,
          line: topTarget.startLine,
          snippet: `${topTarget.heading} (~${topTarget.estTokens} tokens)`,
        },
      ],
      metadata: { tokenCount: alwaysOnTokens },
    });
  }

  return {
    tokenProfile: {
      totalTokens,
      alwaysOnTokens,
      lazyTokens,
      onDemandSkillTokens,
      estimatedSavingsTokens: cappedSavings,
      estimatedSavingsPct,
      byFile,
      bloatSections,
    },
    bloatFindings,
  };
}

function computeHealthScore(findings: Finding[]): number {
  let score = 100;
  for (const f of findings) {
    if (f.severity === "critical") score -= 24;
    else if (f.severity === "high") score -= 12;
    else if (f.severity === "medium") score -= 6;
    else if (f.severity === "low") score -= 2;
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function enforceBundleLimits(inputs: RuleFileInput[]): {
  accepted: RuleFileInput[];
  totalBytes: number;
  truncated: boolean;
} {
  const accepted: RuleFileInput[] = [];
  let totalBytes = 0;
  let truncated = false;

  for (const file of inputs) {
    if (accepted.length >= BUNDLE_LIMITS.maxFiles) {
      truncated = true;
      break;
    }
    const bytes = new TextEncoder().encode(file.content).length;
    if (bytes > BUNDLE_LIMITS.maxFileBytes) {
      truncated = true;
      continue;
    }
    if (totalBytes + bytes > BUNDLE_LIMITS.maxTotalBytes) {
      truncated = true;
      break;
    }
    totalBytes += bytes;
    accepted.push(file);
  }

  return { accepted, totalBytes, truncated };
}

export function auditBundle(rawInputs: RuleFileInput[]): AuditReport {
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  const { accepted, totalBytes, truncated } = enforceBundleLimits(rawInputs);

  const parsedFiles = accepted.map(parseRuleFile);
  const allRules = parsedFiles.flatMap((f) => f.rules);
  const skills: SkillDoc[] = parsedFiles
    .map((f) => f.skill)
    .filter((s): s is SkillDoc => s !== null);

  const conflicts = detectContradictions(allRules);
  const securityFindings = scanSecurity(accepted);
  const skillMatrix = evaluateSkillCollisions(skills);
  const { tokenProfile, bloatFindings } = profileTokens(parsedFiles);

  const skillFindings: Finding[] = skillMatrix.collisions.map((c, idx) => ({
    id: `skill-col-${idx + 1}`,
    ruleId: "SKILL-COLLISION",
    category: "skill_collision",
    severity: "medium",
    title: `Skill trigger collision: ${c.skillA} vs ${c.skillB} (${c.score.toFixed(2)})`,
    message: `BM25/Jaccard collision score ${c.score.toFixed(2)} exceeds 0.65 threshold. Shared terms: ${c.sharedTerms.join(", ") || "general"}.`,
    recommendation: `Add negative triggers. For ${c.skillA}: "${c.suggestedNegativeA}"`,
    locations: [
      { file: c.fileA, line: 1, snippet: `skill: ${c.skillA}` },
      { file: c.fileB, line: 1, snippet: `skill: ${c.skillB}` },
    ],
    metadata: {
      overlapScore: c.score,
      pair: [c.skillA, c.skillB],
    },
  }));

  const parseFindings: Finding[] = [];
  let pCount = 0;
  for (const pf of parsedFiles) {
    for (const w of pf.parseWarnings) {
      pCount += 1;
      parseFindings.push({
        id: `parse-${pCount}`,
        ruleId: "PARSE-YAML",
        category: "parse",
        severity: "low",
        title: "Frontmatter parsing warning",
        message: w,
        recommendation: "Ensure YAML frontmatter uses valid, flat key-value syntax closed with ---.",
        locations: [{ file: pf.path, line: 1, snippet: w }],
      });
    }
  }

  const findings = [
    ...securityFindings,
    ...conflicts,
    ...skillFindings,
    ...bloatFindings,
    ...parseFindings,
  ];

  const severityOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  findings.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  const counts = {
    critical: findings.filter((f) => f.severity === "critical").length,
    high: findings.filter((f) => f.severity === "high").length,
    medium: findings.filter((f) => f.severity === "medium").length,
    low: findings.filter((f) => f.severity === "low").length,
    conflicts: conflicts.length,
    security: securityFindings.length,
    skillCollisions: skillMatrix.collisions.length,
  };

  const ended = typeof performance !== "undefined" ? performance.now() : Date.now();

  return {
    files: parsedFiles,
    rules: allRules,
    findings,
    conflicts,
    securityFindings,
    tokenProfile,
    skillMatrix,
    healthScore: computeHealthScore(findings),
    counts,
    bundleStats: {
      fileCount: accepted.length,
      totalBytes,
      truncated,
    },
    durationMs: Math.round((ended - started) * 100) / 100,
  };
}
