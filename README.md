<p align="center">
  <img src="docs/images/logo.png?raw=true" alt="ruleforge Sentinel Owl Logo" width="130" style="border-radius: 24px;" />
</p>

<h1 align="center">ruleforge</h1>

<p align="center">
  <a href="https://github.com/alexandrmotologa/ruleforge/actions/workflows/ci.yml"><img src="https://github.com/alexandrmotologa/ruleforge/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://ruleforge-five.vercel.app"><img src="https://img.shields.io/badge/Live%20Demo-Vercel-F59E0B?style=flat" alt="Live Demo" /></a>
  <img src="https://img.shields.io/badge/SARIF-v2.1.0-38BDF8?style=flat" alt="SARIF v2.1.0" />
  <img src="https://img.shields.io/badge/TypeScript-Next.js%2015-18181B?style=flat" alt="TypeScript & Next.js 15" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-10B981?style=flat" alt="MIT License" /></a>
</p>

<p align="center">
  Static compiler, contradiction detector, BM25 skill-trigger evaluator, Turn-1 token auditor, and supply-chain security linter (<code>SARIF v2.1.0</code>) for coding-agent instruction files.
</p>

<p align="center">
  <img src="docs/images/ruleforge_demo.gif?raw=true" alt="ruleforge live studio demo" width="900" />
</p>

Live Studio: [ruleforge-five.vercel.app](https://ruleforge-five.vercel.app)

`ruleforge` runs 100% statelessly in browser memory and via Node.js CLI, targeting all five coding-agent rule formats:
- `AGENTS.md`
- `CLAUDE.md`
- `.cursor/rules/*.mdc`
- `.github/copilot-instructions.md`
- `SKILL.md`

## Core Capabilities

- **Cross-Scope Contradiction Detection:** Normalizes imperative directives into canonical `RuleIR` tuples (`file`, `line`, `scope_glob`, `domain`, `polarity`, `entity`, `est_tokens`), checks glob overlap across single and multi-glob frontmatter arrays, and flags both polarity collisions (`+1` vs `-1`) and mutually exclusive tooling choices (`pnpm` vs `npm`, `vitest` vs `jest`, `biome` vs `prettier`, `tabs` vs `spaces`, `uv` vs `poetry`, `zustand` vs `redux`, `app-router` vs `pages-router`).
- **BM25 Skill-Trigger Collision Matrix & Router:** Builds an `M x M` overlap matrix across `SKILL.md` descriptions, flags pairs above `0.65`, suggests negative trigger clauses, and simulates ranked routing probabilities for developer task prompts.
- **Turn-1 Token Budget Profiler:** Estimates always-on tokens using a calibrated BPE-like heuristic, emits `BLOAT_WARN` (`> 2,500`) and `BLOAT_HIGH` (`> 5,000`), and highlights sections suitable for lazy `.mdc` or `SKILL.md` loading.
- **Supply-Chain Security Scanner:** Detects invisible Unicode bidi/zero-width markers (`SEC-UNICODE-001`), hidden HTML comment overrides of any length (`SEC-COMMENT-002`), shell exfiltration chains (`SEC-EXFIL-003`), sensitive credential path reads evaluated per clause (`SEC-CRED-004`), and Base64 blobs decoded strictly in memory for inspection (`SEC-B64-005`).
- **5-Target Synchronized Compiler & SARIF Export:** Compiles a canonical `.agentspec.yaml` manifest into clean `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/*.mdc`, `.github/copilot-instructions.md`, and `SKILL.md` outputs (with YAML-escaped frontmatter and deduplicated paths) plus valid `SARIF v2.1.0` JSON.

## Screenshots

| Multi-File Audit Studio & Conflict Diff | Supply-Chain Scanner (`SEC-UNICODE` & Base64) |
| --- | --- |
| ![Multi-File Audit Studio](docs/images/audit_studio.png?raw=true) | ![Supply-Chain Scanner](docs/images/security_scan.png?raw=true) |

| BM25 Skill-Trigger Collision Matrix | 5-Target Compiler & `SARIF v2.1.0` |
| --- | --- |
| ![Skill Collision Matrix](docs/images/skill_router.png?raw=true) | ![5-Target Compiler](docs/images/compile_sarif.png?raw=true) |

## Ecosystem Positioning

| Companion Project | Responsibility | Boundary vs `ruleforge` |
| --- | --- | --- |
| [n8nflow-guard](https://github.com/alexandrmotologa/n8nflow-guard) | Static security and SARIF linter for n8n workflow JSON files | Targets n8n JSON graphs, not repo instruction files |
| [mcpgraph](https://github.com/alexandrmotologa/mcpgraph) | Runtime multi-MCP LangGraph firewall with schema pinning | Guards live MCP tool calls at runtime |
| [promptevolve](https://github.com/alexandrmotologa/promptevolve) | Genetic task-prompt optimizer scored on JSONL datasets | Optimizes task prompts, not coding-agent rule files |
| [mcpui](https://github.com/alexandrmotologa/mcpui) | `ui://` schema-to-widget compiler and host bridge | Generative UI rendering protocol |
| [evalgraph](https://github.com/alexandrmotologa/evalgraph) | Side-by-side LangGraph `v1 vs v2` trajectory diff | Compares graph execution traces |
| `ruleforge` | Coding-agent instruction compiler, conflict solver, skill router, and security linter | Repository-level instruction governance |

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`:
- `/` : Multi-file audit studio, conflict line-diff inspector, security payload viewer, and drag-and-drop bundle upload.
- `/skills` : `M x M` BM25/Jaccard skill collision heatmap and live task-routing simulator.
- `/compile` : `.agentspec.yaml` manifest editor, 5-target synchronized compiler, `audit.sarif.json` export, and GitHub Actions CI snippet.

## CLI Usage

```bash
# Audit instruction files and fail CI on high/critical findings
npm run cli -- audit ./path/to/repo --sarif audit.sarif.json --fail-on high

# Compile canonical .agentspec.yaml into all 5 synchronized targets
npm run cli -- compile .agentspec.yaml --out ./compiled

# Test which SKILL.md matches a developer task prompt
npm run cli -- route-test ./path/to/skills --query "Fix slow Postgres index query"
```

## Verification

```bash
npm test
npm run typecheck
npm run lint
npm run build
npm run build:cli
```

## Documentation

- [docs/INDEX.md](./docs/INDEX.md)
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- [docs/SECURITY_RULES.md](./docs/SECURITY_RULES.md)

## Mascot

`ruleforge` uses the Sentinel Owl because it spots contradictions, hidden Unicode traps, and context bloat across every branch in the dark.

## License

MIT
