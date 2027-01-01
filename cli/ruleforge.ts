#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {
  auditBundle,
  buildSarifReport,
  compileAgentSpec,
  parseAgentSpec,
  parseRuleFile,
  routeTaskToSkills,
  type RuleFileInput,
  type Severity,
  type SkillDoc,
} from "../src/core/index";

const IGNORE_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  "coverage",
  ".venv",
]);

function isInstructionFile(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, "/");
  const lower = normalized.toLowerCase();
  const base = lower.split("/").pop() ?? lower;
  if (base === "agents.md" || base === "claude.md" || base === "skill.md") {
    return true;
  }
  if (base === "copilot-instructions.md") return true;
  if (lower.includes(".cursor/rules/") && lower.endsWith(".mdc")) return true;
  return false;
}

function collectFiles(rootDir: string): RuleFileInput[] {
  const results: RuleFileInput[] = [];

  function walk(dir: string) {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= 25) return;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORE_DIRS.has(entry.name)) {
          walk(fullPath);
        }
      } else if (entry.isFile()) {
        const rel = path.relative(rootDir, fullPath).replace(/\\/g, "/");
        if (isInstructionFile(rel)) {
          try {
            const stat = fs.statSync(fullPath);
            if (stat.size <= 60 * 1024) {
              results.push({
                path: rel,
                content: fs.readFileSync(fullPath, "utf8"),
              });
            }
          } catch {
            // Skip unreadable file
          }
        }
      }
    }
  }

  walk(rootDir);
  return results;
}

function severityRank(sev: Severity): number {
  switch (sev) {
    case "critical":
      return 4;
    case "high":
      return 3;
    case "medium":
      return 2;
    case "low":
      return 1;
    default:
      return 0;
  }
}

function getFlagValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  return args[idx + 1];
}

function printHelp() {
  console.log(`ruleforge CLI - Coding-agent instruction linter and compiler

Usage:
  ruleforge audit <dir> [--sarif <file>] [--fail-on <critical|high|medium|low>] [--json]
  ruleforge compile <manifest.yaml> [--out <dir>]
  ruleforge route-test <skills-dir> --query "<task prompt>"
`);
}

const VALID_FAIL_ON = new Set<Severity>(["critical", "high", "medium", "low"]);

function runAudit(args: string[]) {
  const targetDir = path.resolve(args[0] ?? ".");
  const sarifPath = getFlagValue(args, "--sarif");
  const hasFailOn = args.includes("--fail-on");
  const rawFailOn = getFlagValue(args, "--fail-on");
  const asJson = args.includes("--json");

  if (hasFailOn) {
    if (!rawFailOn || !VALID_FAIL_ON.has(rawFailOn as Severity)) {
      console.error(
        `Error: invalid or missing value for --fail-on (expected one of: critical, high, medium, low).`
      );
      process.exit(1);
    }
  }
  const failOn = hasFailOn ? (rawFailOn as Severity) : undefined;

  if (!fs.existsSync(targetDir)) {
    console.error(`Error: directory not found: ${targetDir}`);
    process.exit(1);
  }

  const files = collectFiles(targetDir);
  if (files.length === 0) {
    console.log(`No coding-agent instruction files found in ${targetDir}`);
    process.exit(0);
  }

  const report = auditBundle(files);
  if (report.bundleStats.truncated) {
    console.error(
      `Warning: bundle limits reached (max 25 files, 60 KB/file, 500 KB total). Some instruction files were skipped.`
    );
  }

  if (sarifPath) {
    const sarif = buildSarifReport(report);
    const outPath = path.resolve(sarifPath);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(sarif, null, 2), "utf8");
    console.log(`SARIF report written to ${outPath}`);
  }

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(
      `ruleforge audit: ${report.bundleStats.fileCount} files | Health ${report.healthScore}/100 | Always-on tokens: ${report.tokenProfile.alwaysOnTokens}`
    );
    console.log(
      `Findings: ${report.counts.critical} critical, ${report.counts.high} high, ${report.counts.medium} medium, ${report.counts.low} low`
    );
    for (const f of report.findings) {
      const loc = f.locations[0];
      console.log(
        `  [${f.severity.toUpperCase()}] ${f.ruleId} ${loc ? `${loc.file}:${loc.line}` : ""} - ${f.title}`
      );
    }
  }

  if (failOn) {
    const threshold = severityRank(failOn);
    const triggered = report.findings.some((f) => severityRank(f.severity) >= threshold);
    if (triggered) {
      process.exit(1);
    }
  }
}

function runCompile(args: string[]) {
  const manifestPath = path.resolve(args[0] ?? ".agentspec.yaml");
  const outDir = path.resolve(getFlagValue(args, "--out") ?? ".");

  if (!fs.existsSync(manifestPath)) {
    console.error(`Error: manifest not found: ${manifestPath}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(manifestPath, "utf8");
  const { spec, error } = parseAgentSpec(raw);
  if (!spec || error) {
    console.error(`Error parsing manifest: ${error ?? "Unknown error"}`);
    process.exit(1);
  }

  const compiled = compileAgentSpec(spec);
  for (const file of compiled) {
    const fullPath = path.join(outDir, file.path);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, file.content, "utf8");
    console.log(`Wrote ${file.path} (~${file.estTokens} tokens)`);
  }
}

function runRouteTest(args: string[]) {
  const targetDir = path.resolve(args[0] ?? ".");
  const query = getFlagValue(args, "--query");
  if (!query) {
    console.error('Error: missing --query "<task prompt>"');
    process.exit(1);
  }
  const files = collectFiles(targetDir).filter((f) =>
    f.path.toLowerCase().endsWith("skill.md")
  );
  const skills: SkillDoc[] = files
    .map((f) => parseRuleFile(f).skill)
    .filter((s): s is SkillDoc => s !== null);

  if (skills.length === 0) {
    console.log(`No SKILL.md files found in ${targetDir}`);
    process.exit(0);
  }

  const result = routeTaskToSkills(skills, query);
  console.log(`Query: "${result.query}"`);
  for (const m of result.matches) {
    console.log(
      `  ${m.probability.toFixed(1)}%  ${m.skill.name} (BM25=${m.rawScore}) [${m.matchedTerms.join(", ")}]`
    );
  }
  if (result.ambiguous && result.warning) {
    console.log(`WARNING: ${result.warning}`);
    process.exit(2);
  }
}

function main() {
  const [, , command, ...rest] = process.argv;
  if (!command || command === "--help" || command === "-h") {
    printHelp();
    process.exit(0);
  }
  switch (command) {
    case "audit":
      runAudit(rest);
      break;
    case "compile":
      runCompile(rest);
      break;
    case "route-test":
      runRouteTest(rest);
      break;
    default:
      console.error(`Unknown command: ${command}`);
      printHelp();
      process.exit(1);
  }
}

main();
