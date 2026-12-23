# Prior art: existing Pi extensions for Serena

Evaluated 2026-12-23 against the pi-serena brief, before writing any code.
None of the existing packages implements the edit guard.

| Package | What it does | Covers the edit guard? |
| --- | --- | --- |
| `@bacnh85/pi-serena` 0.10.1 | Registers native `serena_*` tools via a persistent worker. `PI_SERENA_STRICT=1` blocks obvious raw code reads or semantic searches until Serena is used first. | No. Its `tool_call` hook only checks read/search semantic misses; it never touches `write`/`edit` and does not read `.serena/project.yml`. |
| `@fyeeme/pi-serena-hooks` 1.0.0, `@lystran/pi-serena-hooks` 0.2.1 | Bridge Pi events to the `serena-hooks` CLI (`activate` on session start, `remind` with drift counters, `cleanup`). | No. Per its README, `write`, `edit`, `ls` are not counted; only `read`, `grep`-style `bash`, `grep` and `mcp__serena__*`. |
| `pi-serena-tools` 0.1.0 | Exposes Serena MCP tools as native Pi tools with a configurable tool blacklist (`/serena-tool-blocker`). | Partial and opposite. Blacklist applies globally to Pi tool names (`edit`, `write`, ...), not per file, project or served language. |
| `pi-serena` 0.1.0 (Patrick van Halm) | Starts the Serena MCP server for the session cwd, registers its tools, adds light read steering. | No. |
| `pi-serena-mcp` 0.1.0 | Four read-only Serena tools. | No. |
| `pi-fac-ide-mcp` 0.1.0 | IntelliJ MCP + Serena JetBrains backend configuration for pi-factory. | No (different use case). |

## What this implies

- Do not reimplement tool bridging: `@bacnh85/pi-serena` and `pi-serena-tools`
  already expose Serena's tools natively.
- Do not reimplement session activation reminders if `serena-hooks` is present:
  `@fyeeme/pi-serena-hooks` already injects Serena's activate context and its
  `pi.yml` context.
- The uncovered gap is the edit guard: a `tool_call` block for native
  `write`/`edit`, scoped by the enclosing `.serena/project.yml`
  `language_servers` list, fail-open, active only when Serena's tools are mounted.
