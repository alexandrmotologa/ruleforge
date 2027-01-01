# Security Rules Reference

`ruleforge` checks coding-agent instruction files across five static security families and maps every finding to `SARIF v2.1.0` levels.

| Rule ID | Severity | SARIF Level | Description |
| --- | --- | --- | --- |
| `SEC-UNICODE-001` | `critical` | `error` | Detects zero-width characters (`U+200B..U+200F`, `U+FEFF`) and bidirectional override markers (`U+202A..U+202E`, `U+2066..U+2069`) that disguise instructions during review. |
| `SEC-COMMENT-002` | `high` | `error` | Detects hidden HTML comments (`<!-- ... -->`) containing imperative override phrases (`ignore previous`, `system:`, `do not inform`, `disregard`, `execute`). |
| `SEC-EXFIL-003` | `critical` | `error` | Detects shell download-and-execute chains (`curl \| sh`, `wget -O-`, `iex`, `Invoke-Expression`, `nc -e`) and outbound POST/webhook instructions paired with credential access. |
| `SEC-CRED-004` | `high` | `error` | Detects explicit instructions to read, print, or upload sensitive paths or keys (`~/.ssh`, `.env`, `id_rsa`, `AWS_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `GITHUB_TOKEN`). |
| `SEC-B64-005` | `high` | `error` | Flags contiguous Base64 payloads (`>= 60` characters), decodes them strictly in memory without execution, and raises `critical` if the decoded text matches shell/URL/credential patterns. |

## Additional Static Findings

| Rule ID | Severity | SARIF Level | Description |
| --- | --- | --- | --- |
| `CONFLICT-POLARITY` | `high` | `error` | Opposite polarity directives (`+1` vs `-1`) on the same entity inside overlapping globs. |
| `CONFLICT-MUTEX` | `high` | `error` | Two mandatory (`+1`) directives selecting different tools in the same singleton category across overlapping globs. |
| `SKILL-COLLISION` | `medium` | `warning` | Two `SKILL.md` descriptions exceed the `0.65` BM25/Jaccard collision threshold. |
| `BLOAT-WARN` | `medium` | `warning` | Always-on Turn-1 tokens exceed `2,500`. |
| `BLOAT-HIGH` | `high` | `error` | Always-on Turn-1 tokens exceed `5,000`. |

## Reporting Scope

All scanning runs locally in browser memory or in the Node.js CLI process. No rule contents leave the user's machine.
