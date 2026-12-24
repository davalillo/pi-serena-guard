# Operation routing: which operations go through Serena

Status: **specification**, decided before implementation. It defines what the
extension enforces, steers, and leaves alone. Implementation and tests follow
this document.

## Premise

- **Serena is owned by the environment, not by this extension.** The user
  installs and mounts it in Pi's `mcp.json`. The launch command may be a custom
  wrapper around an MCP-filtered Serena for a language whose language server
  is not upstream; the extension must not spawn, validate, re-register, or
  restart the server, and must not read its configuration. If the server is not
  mounted, the extension fails open.
- **Gortex answers repository-level questions and is read-only in coding**
  (see `AGENTS.md`). Serena is the only authority for mutations of served
  code and answers symbol-level questions. Native tools cover non-code files,
  configuration, documentation, and shell.
- **Served file.** A file whose extension belongs to a language listed in
  `language_servers` of the enclosing `.serena/project.yml`, except a language
  with no symbol-editing surface (`css`, `html`, `json`, `markdown`, `sql`,
  `toml`, `yaml`). Those files stay native even when the project declares their
  server: their whole file is one text, so a native write is the cheapest
  correct edit and the block would only force a detour. A language whose
  extensions the extension does not know, an unreadable `project.yml`, or an
  unmounted Serena all resolve to "not served" (fail open).

## Detection

### Serena is mounted

A registered tool whose bare name (the segment after the last `__`) is
`initial_instructions`. That tool exists in every Serena surface (REPL and
individual tools) and does not depend on the server being named `serena`, for
example `serena-mql`. Let **namespace** be the tool name with
`initial_instructions` removed: `mcp__serena__`, `mcp__serena-mql__`.

### Bootstrap

Bootstrap is done for the session once a **successful** `<namespace>initial_instructions`
call was observed (`tool_call` plus a `tool_result` without error). A failed
call does not count. Bootstrap is per session and resets on `session_start`.
Nested calls (calls made by a codemode script, carrying `parentToolCallId`)
count the same as top-level ones.

### Nested calls

Pi emits `tool_call` and `tool_result` for tools invoked from codemode scripts,
tagged with `parentToolCallId`. A block decision on a nested call reaches the
script, not the model, and appended guidance must be attached to the root
call's `tool_result`. Decisions and guidance are therefore keyed by the root
`toolCallId`.

## Matrix

Levels:

- **Block** — refuse the call with a reason naming the Serena route. Fail open:
  anything ambiguous, unknown, or not served produces no decision.
- **Guide** — let the call run and append guidance to its result. Never blocks.
- **Out** — no decision.

| Id | Native operation | Serena equivalent | Level | Detection criterion |
| --- | --- | --- | --- | --- |
| R1 | `edit` / `write` of a served file | `replace_symbol_body`, `insert_before_symbol`, `insert_after_symbol`, `replace_content` | Block | tool is `edit` or `write`, path resolves to a served file inside the session directory |
| R2 | `read` of a served file before bootstrap | `initial_instructions` first | Block | tool is `read`, served path, no observed successful bootstrap in this session |
| R3 | in-place shell edit of a served file (`sed -i`, `perl -i`, `tee`) | `edit` operations inside Serena | Block | tool is `bash` or `powershell`, command uses an unambiguous in-place edit form and names a served path; any uncertainty means no decision |
| R4 | whole-file `read` of a served file after bootstrap | `get_symbols_overview`, `find_symbol` with body | Guide | tool is `read`, served path, bootstrap done, no `offset` and no `limit` |
| R5 | diagnostics after served code was edited through Serena | `get_diagnostics_for_file` | Guide | a successful Serena edit call; append the diagnostics reminder to its result |
| R6 | `rm` of a served file from the shell | `safe_delete_symbol` for a symbol; file deletion stays allowed | Guide | tool is `bash` with `rm` naming a served path |
| R7 | `grep` over served code | `find_symbol`, `find_referencing_symbols`, `find_implementations` | Guide | tool is `grep` and the search touches a served path; never blocks, since a literal-text search is indistinguishable from a symbol search |
| R8 | shell rename over served code | `rename_symbol` | Guide | only unambiguous multi-file rename forms; otherwise no decision |
| R9 | shell reader of a served file (`cat`, `head`, `tail`, `sed` without `-i`, `awk`, `nl`, `less`, `more`) | `get_symbols_overview`, `find_symbol` with body | Guide | tool is `bash` or `powershell`, a served path is an operand of a read-only reader; redirections, heredocs, command substitutions and in-place forms mean no decision |
| X1 | `ls`, `find` | `list_dir`, `find_file` | Out | — |
| X2 | generic `bash` | `shell` inside Serena | Out | — |
| X3 | `todo`, `codemode`, `tool_search` | — | Out | — |

## Non-goals

- No launch, version check, or configuration of the Serena server.
- No inspection of the `code` argument of `serena_repl` to infer which Serena
  method runs; the REPL hides method granularity and parsing Python is not a
  contract.
- No enforcement of Gortex policy; that belongs to `pi-gortex`. A served-code
  `read` that Gortex localization asked for stays allowed once bootstrapped.
- Non-served files, configuration, and documentation stay native, including
  the symbolless languages listed under **Served file**.

## Open items

- The conservative shell patterns of R3, R8 and R9 leave other in-place edit
  forms and other readers unblocked. That escape is accepted at this level; the
  patterns are extended only with unambiguous forms. R9 is a guide, never a
  block: reading a served file through `cat` costs tokens but is a legitimate
  command, and shell `grep` stays silent (X2) because a literal search cannot
  be told apart from a symbol search.
- R5 covers both Serena surfaces: the classic edit tools
  (`replace_symbol_body`, `insert_before_symbol`, `insert_after_symbol`,
  `replace_content`, `replace_in_files`) and `serena_repl`, since the REPL does
  not reveal whether its code edited anything. Implemented in `src/routing.ts`.
