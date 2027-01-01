import yaml from "js-yaml";
import { estimateTokens } from "./parser";
import type {
  AgentSpec,
  AuditReport,
  CompiledTargetFile,
  MutexCategory,
} from "./types";

const DEFAULT_KEY_MAP: Record<MutexCategory, keyof AgentSpec["defaults"]> = {
  package_manager: "packageManager",
  test_runner: "testRunner",
  formatter: "formatter",
  indent: "indent",
  python_pkg: "pythonPkg",
  state_mgr: "stateMgr",
  router: "router",
};

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "rule"
  );
}

export function synthesizeAgentSpec(report: AuditReport, project = "my-repo"): AgentSpec {
  const defaults: AgentSpec["defaults"] = {};
  const chosenMutex = new Set<string>();

  for (const rule of report.rules) {
    if (rule.mutexCategory && rule.polarity === 1) {
      const key = DEFAULT_KEY_MAP[rule.mutexCategory];
      if (!chosenMutex.has(key)) {
        chosenMutex.add(key);
        defaults[key] = rule.entity;
      }
    }
  }

  const seenStatements = new Set<string>();
  const rules: AgentSpec["rules"] = [];

  for (const rule of report.rules) {
    // Skip conflicting mutex losers when synthesizing a clean spec
    if (rule.mutexCategory && rule.polarity === 1) {
      const key = DEFAULT_KEY_MAP[rule.mutexCategory];
      if (defaults[key] && defaults[key] !== rule.entity) continue;
    }
    const norm = rule.rawText.trim().toLowerCase();
    if (seenStatements.has(norm)) continue;
    seenStatements.add(norm);
    rules.push({
      scope: rule.scopeGlob,
      category: rule.domain,
      enforce: rule.polarity > 0 ? "always" : "never",
      statement: rule.rawText.trim(),
    });
  }

  const skills: AgentSpec["skills"] = report.skillMatrix.skills.map((skill) => {
    const cleanInstructions = skill.body
      .split(/\r?\n/)
      .map((l) => l.trim().replace(/^[-*+]\s+/, ""))
      .filter((l) => l && !l.startsWith("#") && !l.startsWith("<!--"))
      .slice(0, 6);
    return {
      name: skill.name,
      description: skill.description.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, ""),
      ...(skill.negativeTriggers.length > 0
        ? { negativeTriggers: skill.negativeTriggers }
        : {}),
      instructions:
        cleanInstructions.length > 0
          ? cleanInstructions
          : ["Follow repository security and verification standards."],
    };
  });

  return {
    version: "1",
    project,
    summary: `Unified coding-agent specification synthesized from ${report.bundleStats.fileCount} instruction file(s).`,
    defaults,
    rules: rules.slice(0, 30),
    skills,
  };
}

export function serializeAgentSpec(spec: AgentSpec): string {
  return yaml.dump(spec, { lineWidth: 100, noRefs: true, sortKeys: false });
}

export function parseAgentSpec(rawYaml: string): {
  spec: AgentSpec | null;
  error: string | null;
} {
  try {
    const loaded = yaml.load(rawYaml, { schema: yaml.JSON_SCHEMA });
    if (!loaded || typeof loaded !== "object" || Array.isArray(loaded)) {
      return { spec: null, error: "Manifest must be a YAML mapping object." };
    }
    const obj = loaded as Record<string, unknown>;
    const project = typeof obj.project === "string" ? obj.project.trim() : "project";
    const summary = typeof obj.summary === "string" ? obj.summary.trim() : "";
    const rawDefaults =
      obj.defaults && typeof obj.defaults === "object" && !Array.isArray(obj.defaults)
        ? (obj.defaults as Record<string, unknown>)
        : {};
    const defaults: AgentSpec["defaults"] = {};
    for (const k of [
      "packageManager",
      "testRunner",
      "formatter",
      "indent",
      "pythonPkg",
      "stateMgr",
      "router",
    ] as const) {
      if (typeof rawDefaults[k] === "string" && rawDefaults[k].trim()) {
        defaults[k] = rawDefaults[k].trim();
      }
    }

    const rules: AgentSpec["rules"] = Array.isArray(obj.rules)
      ? obj.rules
          .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
          .map((r) => ({
            scope: typeof r.scope === "string" && r.scope.trim() ? r.scope.trim() : "**",
            category: typeof r.category === "string" ? r.category.trim() : "general",
            enforce: r.enforce === "never" ? ("never" as const) : ("always" as const),
            statement: typeof r.statement === "string" ? r.statement.trim() : "",
          }))
          .filter((r) => r.statement.length > 0)
      : [];

    const skills: AgentSpec["skills"] = Array.isArray(obj.skills)
      ? obj.skills
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
          .map((s) => ({
            name: typeof s.name === "string" && s.name.trim() ? s.name.trim() : "custom-skill",
            description: typeof s.description === "string" ? s.description.trim() : "",
            negativeTriggers: Array.isArray(s.negativeTriggers)
              ? s.negativeTriggers.filter((t): t is string => typeof t === "string" && t.trim().length > 0)
              : undefined,
            instructions: Array.isArray(s.instructions)
              ? s.instructions.filter((i): i is string => typeof i === "string" && i.trim().length > 0)
              : [],
          }))
      : [];

    return {
      spec: {
        version: "1",
        project,
        summary,
        defaults,
        rules,
        skills,
      },
      error: null,
    };
  } catch (err) {
    return {
      spec: null,
      error: err instanceof Error ? err.message : "Invalid YAML manifest.",
    };
  }
}

function formatDefaultsLines(defaults: AgentSpec["defaults"]): string[] {
  const lines: string[] = [];
  if (defaults.packageManager) lines.push(`- Package manager: always use \`${defaults.packageManager}\`.`);
  if (defaults.testRunner) lines.push(`- Test runner: always use \`${defaults.testRunner}\`.`);
  if (defaults.formatter) lines.push(`- Formatter: always use \`${defaults.formatter}\`.`);
  if (defaults.indent) lines.push(`- Indentation: always use ${defaults.indent}.`);
  if (defaults.pythonPkg) lines.push(`- Python environment: always use \`${defaults.pythonPkg}\`.`);
  if (defaults.stateMgr) lines.push(`- Client state: always use \`${defaults.stateMgr}\`.`);
  if (defaults.router) lines.push(`- Routing architecture: always use \`${defaults.router}\`.`);
  return lines;
}

export function compileAgentSpec(spec: AgentSpec): CompiledTargetFile[] {
  const defaultsLines = formatDefaultsLines(spec.defaults);
  const globalRules = spec.rules.filter((r) => r.scope === "**");
  const scopedRules = spec.rules.filter((r) => r.scope !== "**");

  const globalBullets = globalRules.map(
    (r) => `- ${r.statement.replace(/^[-*+]\s+/, "")}`
  );
  const scopedBullets = scopedRules.map(
    (r) => `- [${r.scope}] ${r.statement.replace(/^[-*+]\s+/, "")}`
  );

  // 1. AGENTS.md
  const agentsContent = [
    `# ${spec.project} Agent Instructions`,
    "",
    spec.summary || "Canonical coding-agent instructions compiled from .agentspec.yaml.",
    "",
    "## Tooling Defaults",
    ...(defaultsLines.length > 0 ? defaultsLines : ["- Keep tooling consistent across packages."]),
    "",
    "## Repository Rules",
    ...(globalBullets.length > 0 ? globalBullets : ["- Follow existing repository conventions."]),
    ...(scopedBullets.length > 0 ? ["", "## Scoped Overrides", ...scopedBullets] : []),
    "",
    "## On-Demand Skills",
    ...(spec.skills.length > 0
      ? spec.skills.map((s) => `- \`${s.name}\`: ${s.description}`)
      : ["- None configured."]),
    "",
  ].join("\n");

  // 2. CLAUDE.md
  const claudeContent = [
    `# CLAUDE.md`,
    "",
    `Project: **${spec.project}** (compiled from \`.agentspec.yaml\`).`,
    "",
    "## Canonical Defaults",
    ...(defaultsLines.length > 0 ? defaultsLines : ["- Keep repository tooling uniform."]),
    "",
    "## Core Constraints",
    ...(globalBullets.length > 0 ? globalBullets : ["- Keep diffs minimal and verified."]),
    ...(scopedBullets.length > 0 ? ["", "## Path-Scoped Rules", ...scopedBullets] : []),
    "",
  ].join("\n");

  // 3. .cursor/rules/*.mdc (group by scope)
  const scopeGroups = new Map<string, string[]>();
  if (defaultsLines.length > 0 || globalBullets.length > 0) {
    scopeGroups.set("**", [...defaultsLines, ...globalBullets]);
  }
  for (const r of scopedRules) {
    const arr = scopeGroups.get(r.scope) ?? [];
    arr.push(`- ${r.statement.replace(/^[-*+]\s+/, "")}`);
    scopeGroups.set(r.scope, arr);
  }

  const usedPaths = new Set<string>();
  const uniquePath = (basePath: string): string => {
    if (!usedPaths.has(basePath)) {
      usedPaths.add(basePath);
      return basePath;
    }
    const dot = basePath.lastIndexOf(".");
    const stem = dot === -1 ? basePath : basePath.slice(0, dot);
    const ext = dot === -1 ? "" : basePath.slice(dot);
    let idx = 2;
    while (usedPaths.has(`${stem}-${idx}${ext}`)) {
      idx += 1;
    }
    const candidate = `${stem}-${idx}${ext}`;
    usedPaths.add(candidate);
    return candidate;
  };

  const dumpFrontmatter = (obj: Record<string, unknown>): string =>
    yaml
      .dump(obj, { lineWidth: -1, noRefs: true, forceQuotes: true, quotingType: '"' })
      .trimEnd();

  const mdcFiles: CompiledTargetFile[] = [];
  for (const [scope, bullets] of scopeGroups.entries()) {
    const fileSlug = scope === "**" ? "00-core" : slugify(scope);
    const frontmatter = dumpFrontmatter({
      description: scope === "**" ? "Core repository rules" : `Scoped rules for ${scope}`,
      globs: scope,
      alwaysApply: scope === "**",
    });
    const mdcContent = [
      "---",
      frontmatter,
      "---",
      "",
      `# ${scope === "**" ? `${spec.project} Core Rules` : `Rules for ${scope}`}`,
      "",
      ...bullets,
      "",
    ].join("\n");
    mdcFiles.push({
      target: "cursor_mdc",
      path: uniquePath(`.cursor/rules/${fileSlug}.mdc`),
      content: mdcContent,
      estTokens: estimateTokens(mdcContent),
    });
  }

  // 4. .github/copilot-instructions.md
  const copilotContent = [
    `# Copilot Instructions for ${spec.project}`,
    "",
    "Generated from `.agentspec.yaml` via ruleforge.",
    "",
    "## Standards",
    ...defaultsLines,
    ...globalBullets,
    ...(scopedBullets.length > 0 ? ["", "## Area-Specific Notes", ...scopedBullets] : []),
    "",
  ].join("\n");

  // 5. SKILL.md modules
  const skillFiles: CompiledTargetFile[] = spec.skills.map((skill) => {
    const negClause =
      skill.negativeTriggers && skill.negativeTriggers.length > 0
        ? ` Do not use for ${skill.negativeTriggers.join("; ")}.`
        : "";
    const frontmatter = dumpFrontmatter({
      name: skill.name,
      description: `${skill.description}${negClause}`,
    });
    const content = [
      "---",
      frontmatter,
      "---",
      "",
      `# ${skill.name}`,
      "",
      ...skill.instructions.map((line) => `- ${line}`),
      "",
    ].join("\n");
    const baseDir = slugify(skill.name);
    let skillPath = `skills/${baseDir}/SKILL.md`;
    if (usedPaths.has(skillPath)) {
      let idx = 2;
      while (usedPaths.has(`skills/${baseDir}-${idx}/SKILL.md`)) {
        idx += 1;
      }
      skillPath = `skills/${baseDir}-${idx}/SKILL.md`;
    }
    usedPaths.add(skillPath);
    return {
      target: "skill_md",
      path: skillPath,
      content,
      estTokens: estimateTokens(content),
    };
  });

  return [
    {
      target: "agents_md",
      path: "AGENTS.md",
      content: agentsContent,
      estTokens: estimateTokens(agentsContent),
    },
    {
      target: "claude_md",
      path: "CLAUDE.md",
      content: claudeContent,
      estTokens: estimateTokens(claudeContent),
    },
    ...mdcFiles,
    {
      target: "copilot_md",
      path: ".github/copilot-instructions.md",
      content: copilotContent,
      estTokens: estimateTokens(copilotContent),
    },
    ...skillFiles,
  ];
}

export function buildCiSnippet(): string {
  return `name: Agent Rules Lint

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read
  security-events: write

jobs:
  ruleforge:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npx ruleforge audit . --sarif audit.sarif.json --fail-on high
      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: audit.sarif.json
`;
}
