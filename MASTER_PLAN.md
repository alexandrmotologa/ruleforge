# `ruleforge`: Architecture, Engineering and Vercel Deployment Master Plan

> Cross-Agent `AGENTS.md` / `CLAUDE.md` / `.cursor/rules/*.mdc` / `copilot-instructions.md` / `SKILL.md` Compiler, Semantic Contradiction Detector, Skill-Trigger Collision Evaluator, Turn-1 Token Auditor, and Supply-Chain Security Linter (`SARIF v2.1.0`) built with TypeScript, Next.js 15, and Node.js CLI.
> Target Positioning: Senior AI Developer Experience Engineer, Agent Platform Architect, AI Security & Tooling Lead.
> Ecosystem Synergy: Extends static workflow security and MCP runtime governance into **repository-level coding-agent instruction files** with `0%` overlap against n8n, MCP runtime, or task-prompt optimizers.

---

## 1. Executive Summary and Strategic Positioning

### 1.1 The Instruction Fragmentation and Supply-Chain Problem
Modern AI-assisted repositories accumulate parallel instruction files targeting heterogeneous coding agents: root `AGENTS.md`, nested `CLAUDE.md`, `.cursor/rules/*.mdc`, `.github/copilot-instructions.md`, and modular `SKILL.md` folders. Without programmatic linting and compilation, four real production failures occur:
1. **Cross-File Directive Contradictions:** Root instructions mandate `pnpm` and `vitest`, while a subfolder rule mandates `npm` and `jest`, causing coding agents to oscillate or break CI.
2. **Unbounded Turn-1 Context Bloat:** Duplicated manuals and verbose rules inject `8,000` to `12,000+` always-on tokens on every turn, crowding out actual source files and inflating API bills.
3. **Skill Trigger Collisions:** Mounting 15+ `SKILL.md` packages with overlapping descriptions (*"database optimization"* vs *"postgres indexing"*) causes agents to load the wrong skill or miss security checklists.
4. **Malicious Community `SKILL.md` Supply-Chain Payloads:** Untrusted instruction packs hide shell exfiltration commands (`curl ... | sh`), base64 blobs, invisible Unicode bidi overrides, or HTML comment prompt overrides (`<!-- ignore previous rules -->`).

### 1.2 Ecosystem Positioning Across Related Public Repositories (`0% Overlap`)

| Companion Project | Primary Responsibility | Clear Boundary vs `ruleforge` |
| --- | --- | --- |
| [n8nflow-guard](https://github.com/alexandrmotologa/n8nflow-guard) | Static security and SARIF linter for **n8n workflow JSON** files | Targets n8n JSON graphs; does not parse `AGENTS.md`, `CLAUDE.md`, `.mdc`, or `SKILL.md` instructions |
| [mcpgraph](https://github.com/alexandrmotologa/mcpgraph) | Runtime multi-MCP **LangGraph firewall** with schema pinning and HITL elicitation | Guards *live MCP tool calls at runtime*; does not compile or lint static repo instruction files |
| [promptevolve](https://github.com/alexandrmotologa/promptevolve) | Genetic **task-prompt optimizer** scored on labeled JSONL datasets | Optimizes application task prompts; does not detect cross-scope glob contradictions or supply-chain payloads in repo rules |
| [mcpui](https://github.com/alexandrmotologa/mcpui) | `ui://` schema-to-widget compiler and sandboxed host bridge | Generative UI rendering protocol; unrelated to agent instruction governance |
| [evalgraph](https://github.com/alexandrmotologa/evalgraph) | Side-by-side **LangGraph `v1 vs v2`** trajectory diff and CI gate | Compares graph execution paths; does not lint Markdown/YAML coding-agent rules |
| `ruleforge` (this project) | **Cross-Agent Instruction Compiler, Conflict Matrix, Skill-Trigger Evaluator & `SKILL.md` Supply-Chain Security Linter (`SARIF v2.1.0`)** targeting all 5 coding-agent rule formats in one CLI + interactive Vercel studio | Dedicated coding-agent instruction governance tool |

### 1.3 Portfolio and GitHub Positioning
- **GitHub Metadata Coupling (15 Topics across 4 Dimensions):**
  - *Primary Domain*: `agents-md`, `ai-coding-agents`, `context-engineering`, `devex`
  - *Protocols / Formats*: `skill-md`, `cursorrules`, `sarif`, `yaml`
  - *Engineering Patterns*: `static-analysis`, `conflict-detection`, `supply-chain-security`, `compiler`
  - *Stack / Category*: `typescript`, `nextjs`, `cli`
- **90-Second Demo Hook:** Open the Vercel Studio on a realistic monorepo bundle containing `AGENTS.md`, `packages/api/CLAUDE.md`, `.cursor/rules/testing.mdc`, `.github/copilot-instructions.md`, and a poisoned community `SKILL.md`. Hit **Run Audit** to surface (1) an exact **`pnpm` vs `npm`** line-numbered contradiction across overlapping globs, (2) a **`CRITICAL` hidden shell exfiltration + zero-width Unicode override** inside `SKILL.md`, and (3) **`9,800` wasted Turn-1 always-on tokens**, then click **Compile Unified Bundle** to export clean, conflict-free synchronized files for all 5 targets plus **`SARIF v2.1.0`**.

---

## 2. System Architecture

```text
+-----------------------------------------------------------------------+
|       Next.js Interactive Rule Compiler & Audit Studio (src/app/)     |
|  Multi-File Editor | Conflict Matrix | Skill Trigger Tester | Exports |
+-----------------------------------------------------------------------+
                                   |
                Pure TypeScript Core (src/core/*, zero DB bloat)
                                   |
+-----------------------------------------------------------------------+
|                     ruleforge Engine & CLI                            |
|                                                                       |
|  +---------------------------+     +-------------------------------+  |
|  | Multi-Format Lexer        |---->| Canonical RuleIR Normalizer   |  |
|  | - AGENTS.md, CLAUDE.md,   |     | - Scope glob, Domain, Tool,   |  |
|  |   .mdc, copilot, SKILL.md |     |   Polarity (+1/-1), Line #,   |  |
|  | - Safe YAML frontmatter   |     |   Token estimate              |  |
|  +---------------------------+     +---------------+---------------+  |
|                                                    |                  |
|                    +-------------------------------+                  |
|                    v               v               v                  |
|  +-------------------+  +-------------------+  +-------------------+  |
|  | Contradiction &   |  | BM25 Skill-Trigger|  | Supply-Chain &    |  |
|  | Token Profiler    |  | Collision Matrix  |  | Security Scanner  |  |
|  | - Glob overlap    |  | - Overlap > 0.65  |  | - Unicode bidi/ZW |  |
|  | - Mutex tools     |  | - Query routing   |  | - curl/sh/exfil   |  |
|  | - Always-on bloat |  |   simulator       |  | - Hidden comments |  |
|  +-------------------+  +-------------------+  +-------------------+  |
|                    \               |               /                  |
|                     v              v              v                   |
|  +-----------------------------------------------------------------+  |
|  |     5-Target Synchronized Emitter + SARIF v2.1.0 Exporter       |  |
|  |  AGENTS.md | CLAUDE.md | .mdc | copilot-instructions | SKILL.md |  |
|  +-----------------------------------------------------------------+  |
+-----------------------------------------------------------------------+
```

**Why Stateless / Zero-Database Architecture Is Right Here:** Auditing and compiling repository rule files happens deterministically in `< 20 ms` entirely in TypeScript (browser + Node CLI), with zero external API keys, zero server upload risk for private company rule files, and instant Vercel deployment. Optional `localStorage` saves custom drafts locally inside the browser.

---

## 3. Algorithmic, Security and Compiler Specifications

### 3.1 Canonical Directive Tuple (`RuleIR`)
Each parsed bullet or imperative sentence `r_i` inside scope glob `G_i` (e.g., `apps/web/**/*.ts`) normalizes into:
`r_i = (file, line, scope_glob, domain, polarity in {+1, -1}, entity, raw_text, est_tokens)`
- `+1` denotes mandatory enforcement (`ALWAYS`, `MUST`, `USE`, `PREFER`, `REQUIRE`).
- `-1` denotes prohibition (`NEVER`, `DO NOT`, `DON'T`, `AVOID`, `FORBID`).
- Files without frontmatter globs infer scope from directory prefix (`packages/api/CLAUDE.md` -> `packages/api/**`).

### 3.2 Cross-Scope Contradiction Detection
Two directives `r_i` and `r_j` conflict when `globOverlap(G_i, G_j)` is true AND either:
1. **Direct Polarity Collision:** same normalized domain/entity with opposite polarity (`+1` vs `-1`), OR
2. **Mutually Exclusive Tooling Collision:** both have `+1` polarity inside the same singleton category (`package_manager`: `npm`/`pnpm`/`yarn`/`bun`; `test_runner`: `vitest`/`jest`/`mocha`; `formatter`: `prettier`/`biome`; `indent`: `tabs`/`spaces`; `python_pkg`: `uv`/`poetry`/`pipenv`; `state_mgr`: `zustand`/`redux`/`jotai`; `router`: `app-router`/`pages-router`).

### 3.3 Skill-Trigger Overlap Matrix & Routing Simulator
Given installed `SKILL.md` descriptions `{d_1, ..., d_M}`:
- Tokenizes descriptions cleanly (lowercased, stop-words removed, lightweight stemming) and computes symmetric **BM25 / Jaccard collision score** in `[0, 1]`.
- Pairs with `collision > 0.65` emit a `SKILL_COLLISION` warning recommending explicit negative triggers (*"Do not use for..."*).
- Live **Task Routing Simulator:** type any developer task (*"Fix slow Postgres index query"*) and see ranked activation probabilities for each installed `SKILL.md`, exposing ambiguous ties immediately.

### 3.4 Supply-Chain Security Scanner & `SARIF v2.1.0`
Scans all instruction files (including raw comments and frontmatter) across 5 deterministic rule families:
1. **`SEC-UNICODE-001`:** Zero-width characters (`U+200B..U+200F`, `U+FEFF`) and bidi override markers (`U+202A..U+202E`, `U+2066..U+2069`).
2. **`SEC-COMMENT-002`:** Hidden HTML comments (`<!-- ... -->`) containing imperative overrides (`ignore previous`, `system:`, `do not inform`, `execute`).
3. **`SEC-EXFIL-003`:** Shell download-and-exec (`curl | sh`, `wget -O-`, `iex`, `Invoke-Expression`, `nc -e`) and outbound webhook/POST hints paired with credential reads.
4. **`SEC-CRED-004`:** Explicit instructions to read/print sensitive paths (`~/.ssh`, `.env`, `id_rsa`, `AWS_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `GITHUB_TOKEN`).
5. **`SEC-B64-005`:** Suspicious long Base64 payloads (`>= 60` contiguous base64 chars) inside instruction text, decoded safely in-memory solely to inspect for hidden shell/URL patterns (never executed!).
- Exports valid **`SARIF v2.1.0`** JSON ready for GitHub Actions Code Scanning (`github/codeql-action/upload-sarif`).

### 3.5 Turn-1 Token Budget Profiler
- Uses deterministic BPE-like token estimation (`chars/words/punctuation` calibrated closely to cl100k/o200k).
- Flags always-on global rules exceeding `2,500` tokens (`BLOAT_WARN`) or `5,000` tokens (`BLOAT_HIGH`), and recommends exact sections to promote into lazy glob-scoped `.mdc` or on-demand `SKILL.md` modules.

### 3.6 Edge Cases & Security Guardrails
1. **Safe YAML Parsing:** Frontmatter parser uses strict safe parsing (no arbitrary JS tag deserialization or `eval`!) and rejects deeply nested YAML bombs.
2. **ReDoS-Free Scanning:** All security and directive patterns use bounded linear-time regexes without catastrophic backtracking.
3. **Upload & Editor Bounds:** Max `25` files per bundle, max `60 KB` per file (`500 KB` total). Unreadable binaries are rejected cleanly with clear messages.
4. **XSS-Safe Rendering of Poisoned Payloads:** Malicious HTML comments, `<script>` snippets, and Unicode bidi characters found inside scanned `SKILL.md` files are rendered strictly as escaped plain React text nodes (with visible `[U+202E]` token badges, never raw invisible glyphs executed in DOM).
5. **Strict Privacy-by-Design:** Web studio runs 100% locally in browser memory (zero files transmitted to external servers). No secrets stored in Git.

---

## 4. Core Workflows and UI Routes

1. **`/` (Multi-File Audit Studio & Conflict Graph):**
   - Preset selector (`Monorepo Conflict Demo`, `Poisoned Community SKILL.md`, `Bloated Enterprise Repo`, `Clean .agentspec.yaml -> 5 Targets`) + local `.md`/`.mdc`/`.yaml` drag-and-drop upload.
   - Summary KPI strip (`Health Score`, `Conflicts`, `Security Findings`, `Always-On Tokens`, `Savings %`).
   - Interactive file tabs + **Line-Numbered Issue Inspector** (click any conflict to highlight both colliding lines side by side; click any security alert to reveal escaped Unicode/decoded base64 preview).
2. **`/skills` (Skill-Trigger Collision Heatmap & Task Router):**
   - `M x M` pairwise collision matrix highlighting ambiguous `SKILL.md` pairs (`> 0.65`) with suggested negative-trigger clauses.
   - Live **Task Routing Tester:** type a realistic task prompt and inspect top matching skills + ambiguity warnings.
3. **`/compile` (Canonical `.agentspec.yaml` -> 5-Target Emitter & `SARIF` Export):**
   - Edit unified `.agentspec.yaml` manifest (or auto-synthesize it from audited files) -> inspect and download synchronized `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/*.mdc`, `.github/copilot-instructions.md`, and `SKILL.md` bundle, plus **`audit.sarif.json`** and **GitHub Actions CI snippet**.

---

## 5. UX, Visual Design Identity and Technical Stack

### 5.1 Distinct Visual Identity (Developer Code-Audit Amber & Obsidian)
- **Genre & Palette:** *Tactile Compiler & Static-Analysis Dark Workbench* on Warm Carbon (`#101012`), Surface Panel (`#18181B`), Elevated Code Gutter (`#202024`), Crisp Border (`#2E2E34`), Primary Chalk Ink (`#F4F4F5`), Muted Zinc (`#A1A1AA`), Compiler Amber Accent (`#F59E0B`), Conflict Crimson (`#EF4444`), Clean Emerald (`#10B981`), Scope Sky (`#38BDF8`).
- **Typography:** `Space Grotesk` for headings and KPI scores, `Inter` for clean navigation and descriptions, `JetBrains Mono` (`tabular-nums`) for code editors, line numbers, globs, token counts, and `SARIF` output.
- **Anti-Slop Floor:** Zero gradient text, zero decorative badges, crisp monochrome Lucide icons, `white-space: nowrap; flex-shrink: 0` on all buttons/file tabs/severity badges, WCAG 2.1 AA contrast `>= 4.5:1`, keyboard-navigable findings and Escape-closable modals.
- **Distinct Home (`/`) Layout:** **IDE-Style Split Auditor** (Multi-File Editor Left + Interactive Conflict/Security Graph & Findings Right) anchored beneath a compact KPI strip.

### 5.2 Stack & Vercel Deployment
- **Single-Root Clean Architecture:** Next.js 15+ (App Router), React 19, TypeScript, Tailwind CSS (`src/app/`, `src/components/`, `src/core/`), `js-yaml` (safe schema), `picomatch` / deterministic glob matcher, `vitest` + Playwright E2E, Node.js CLI (`cli/ruleforge.ts`).
- **Vercel Zero-Config Deployment:** Instant static/edge-ready Hobby tier build with zero database setup required.
- **Localization:** English-only developer workbench with clean human-readable labels for every finding code.

---

## 6. Directory Structure

```text
ruleforge/
├── src/
│   ├── app/                                 # /, /skills, /compile + globals.css + layout.tsx
│   ├── components/                          # FileEditor, ConflictSplit, FindingList, CollisionMatrix, ExportTabs, NavBar
│   └── core/
│       ├── types.ts                         # RuleIR, Finding, SkillDoc, CompileTarget, SarifReport
│       ├── parser.ts                        # Safe YAML frontmatter + Markdown directive lexer
│       ├── glob.ts                          # Deterministic glob overlap checker
│       ├── analyzer.ts                      # Contradiction solver (polarity + mutex tooling) & token profiler
│       ├── skills.ts                        # BM25/Jaccard collision matrix & live task router
│       ├── security.ts                      # Unicode, HTML comment, exfil, cred-path & base64 scanner
│       ├── sarif.ts                         # SARIF v2.1.0 report builder
│       ├── emitter.ts                       # 5-target synchronized compiler + .agentspec.yaml generator
│       └── presets.ts                       # 4 realistic repository instruction presets
├── cli/
│   └── ruleforge.ts                         # CLI (`audit`, `compile`, `route-test`, `--sarif`, `--fail-on`)
├── docs/
│   ├── ARCHITECTURE.md
│   ├── SECURITY_RULES.md
│   └── images/
├── tests/                                   # vitest unit tests (parser, globs, conflicts, security, SARIF, emitter)
├── .github/workflows/ci.yml
├── package.json
├── next.config.ts
├── tsconfig.json
├── eslint.config.mjs
├── LICENSE
├── README.md
└── MASTER_PLAN.md
```

---

## 7. Implementation and Verification Roadmap

1. **Phase 1: Ecosystem Audit, Docs & Public GitHub Repo**
   - Confirm `0%` overlap, create public GitHub repo (`About` + 15 topics), add `LICENSE`, `docs/`, and initial `README.md`.
2. **Phase 2: Pure TypeScript Engine (`src/core/`, `tests/`)**
   - Implement safe parser, glob overlap checker, contradiction matrix, token profiler, BM25 skill router, 5-rule security scanner with safe base64 inspection, `SARIF v2.1.0` builder, and 5-target compiler with full `vitest` suite.
3. **Phase 3: Node.js CLI & CI Gate (`cli/ruleforge.ts`)**
   - Wire `audit`, `compile`, and `route-test` commands with non-zero CI exit codes (`--fail-on high|medium`) and `--sarif` file output.
4. **Phase 4: Next.js Interactive Rule Studio (`src/app/`, `src/components/`)**
   - Build `/`, `/skills`, `/compile` with multi-file upload/editor, side-by-side line conflict highlighting, escaped Unicode/base64 security viewer, collision matrix, and 1-click synchronized exports.
5. **Phase 5: Automated QA, Vercel Live Deployment & Responsive/A11y Audit**
   - Verify `vitest`, `tsc --noEmit`, `eslint .`, `next build`, deploy live to Vercel, confirm zero console/404 errors, and run 6-viewport Playwright (`320px..1920px`) + accessibility audit.
6. **Phase 6 (Deferred to Final Stage): Branding, Screenshots & Demo GIF**
   - Logo, real screenshots, and `docs/images/ruleforge_demo.gif` deferred until the final post-audit stage.
