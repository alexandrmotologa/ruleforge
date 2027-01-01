# Architecture

`ruleforge` is a deterministic, zero-database static analyzer and compiler for repository-level coding-agent instructions. Both the Next.js 15 web studio and the Node.js CLI execute the same pure TypeScript engine under `src/core/`.

## Pipeline

1. **Multi-Format Lexer (`src/core/parser.ts`)**
   - Detects format from file path: `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/*.mdc`, `.github/copilot-instructions.md`, `SKILL.md`, and `.agentspec.yaml`.
   - Extracts YAML frontmatter using `js-yaml` with `JSON_SCHEMA` (no arbitrary JS tag deserialization) and depth/size bounds.
   - Infers scope globs from frontmatter (`globs`) or directory prefix (`packages/api/CLAUDE.md` maps to `packages/api/**`).
   - Normalizes imperative lines into `RuleIR` tuples with polarity (`+1` enforce, `-1` forbid), normalized entity/domain, singleton tool category, line number, and Turn-1 token estimate.

2. **Glob Overlap & Contradiction Solver (`src/core/glob.ts`, `src/core/analyzer.ts`)**
   - Computes conservative overlap between two scope globs (segment-wise matching supporting `*`, `**`, `?`, brace expansion, and prefix containment).
   - Flags two conflict classes:
     - `DIRECT_POLARITY`: matching entity/domain across overlapping scopes with opposite polarity (`+1` vs `-1`).
     - `MUTEX_TOOLING`: both `+1` in the same singleton category (`package_manager`, `test_runner`, `formatter`, `indent`, `python_pkg`, `state_mgr`, `router`).
   - Profiles always-on Turn-1 tokens using a calibrated BPE-like estimator. Emits `BLOAT_WARN` above `2,500` tokens and `BLOAT_HIGH` above `5,000` tokens.

3. **BM25 Skill-Trigger Collision Evaluator (`src/core/skills.ts`)**
   - Tokenizes `SKILL.md` names and descriptions with stop-word removal and lightweight stemming.
   - Builds an `M x M` symmetric collision matrix combining BM25 relevance and Jaccard token overlap normalized to `[0, 1]`.
   - Flags pairs above `0.65` with `SKILL_COLLISION` and suggests explicit negative trigger clauses.
   - Exposes a live task-routing simulator returning ranked skill probabilities and ambiguity warnings.

4. **Supply-Chain Security Scanner (`src/core/security.ts`)**
   - Scans raw text (including comments and frontmatter) using linear-time patterns across five rule families (`SEC-UNICODE-001` through `SEC-B64-005`).
   - Decodes Base64 candidates in memory solely for inspection, never executing decoded content.
   - Produces escaped display tokens (for example `[U+202E]`) so malicious glyphs are never rendered invisibly or executed in the DOM.

5. **5-Target Compiler & SARIF Exporter (`src/core/emitter.ts`, `src/core/sarif.ts`)**
   - Compiles a canonical `.agentspec.yaml` manifest into synchronized `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/*.mdc`, `.github/copilot-instructions.md`, and `SKILL.md` outputs.
   - Synthesizes a clean `.agentspec.yaml` draft from audited files, deduplicating conflicting entries.
   - Exports `SARIF v2.1.0` JSON compatible with GitHub Actions Code Scanning.

## Guardrails

- Max `25` files per bundle, `60 KB` per file, `500 KB` total.
- No server-side file persistence or external network requests during analysis.
- Strict React plain-text escaping for every scanned payload preview.
