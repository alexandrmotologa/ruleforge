# ruleforge

Static compiler, contradiction detector, BM25 skill-trigger evaluator, Turn-1 token auditor, and supply-chain security linter (`SARIF v2.1.0`) for coding-agent instruction files.

Targets all five instruction formats in one stateless TypeScript engine, Next.js 15 web studio, and Node.js CLI:
- `AGENTS.md`
- `CLAUDE.md`
- `.cursor/rules/*.mdc`
- `.github/copilot-instructions.md`
- `SKILL.md`

## Core Capabilities

- **Cross-Scope Contradiction Detection:** Normalizes imperative directives into canonical `RuleIR` tuples (`file`, `line`, `scope_glob`, `domain`, `polarity`, `entity`, `est_tokens`), checks glob overlap, and flags both polarity collisions (`+1` vs `-1`) and mutually exclusive tooling choices (`pnpm` vs `npm`, `vitest` vs `jest`, `biome` vs `prettier`, `tabs` vs `spaces`, `uv` vs `poetry`, `zustand` vs `redux`, `app-router` vs `pages-router`).
- **BM25 Skill-Trigger Collision Matrix & Router:** Builds an `M x M` overlap matrix across `SKILL.md` descriptions, flags pairs above `0.65`, suggests negative trigger clauses, and lets you test real task prompts against ranked skill probabilities.
- **Turn-1 Token Budget Profiler:** Estimates always-on tokens using a calibrated BPE-like heuristic, emits `BLOAT_WARN` (`> 2,500`) and `BLOAT_HIGH` (`> 5,000`), and highlights sections suitable for lazy `.mdc` or `SKILL.md` loading.
- **Supply-Chain Security Scanner:** Detects invisible Unicode bidi/zero-width markers (`SEC-UNICODE-001`), hidden HTML comment overrides (`SEC-COMMENT-002`), shell exfiltration chains (`SEC-EXFIL-003`), sensitive credential path reads (`SEC-CRED-004`), and Base64 blobs decoded strictly in memory for inspection (`SEC-B64-005`).
- **5-Target Synchronized Compiler & SARIF Export:** Compiles a canonical `.agentspec.yaml` manifest into clean `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/*.mdc`, `.github/copilot-instructions.md`, and `SKILL.md` outputs plus valid `SARIF v2.1.0` JSON.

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

## License

MIT
