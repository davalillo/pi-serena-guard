<!-- serena-gortex-agent-tools:begin -->
# Agent Tooling: Serena and Gortex

This repository is wired with two complementary code-intelligence tools. Keep
their responsibilities separate; do not substitute one for the other because a
name or operation looks superficially similar.

## Responsibilities

**Gortex — repository knowledge graph (read-only in coding).** Use Gortex for
structural and architectural questions about the repo as a whole:

- Locating the relevant area of code for a task before reading whole files.
- Architecture, communities, dependencies/dependents, call graph, co-change,
  hotspots, and blast radius of a planned change (run `change(operation:"impact")`
  before modifying shared code).
- Selecting a bounded, relevant working set and finding related tests.

Gortex is never an editing authority: do not use it to modify source, and treat
graph reachability as architectural evidence, not semantic proof.

**Serena — symbol-level code intelligence.** Serena exposes two tools:
`initial_instructions` (returns the manual and a session id; call it once per
session before any `serena_repl` call) and `serena_repl` (a Python REPL where
every operation is a method on `s`, grouped in facades: `s.lsp`, `s.fs`,
`s.edit`, `s.mem`, `s.shell`, `s.cfg`). Use Serena for:

- Definitions, references, implementations and call chains of a specific symbol.
- Reading symbol bodies, diagnostics, and symbol overviews.
- Refactorings with semantics that matter: renames, whole-symbol edits,
  post-edit verification.

Never guess a signature or result attribute: ask `s.info(...)` first, and return
exactly one trailing expression from a REPL cell.

## Precedence and boundaries

| Question | Answered by |
|---|---|
| Which parts of the repo are relevant? | Gortex |
| Which exact symbols and references are involved? | Serena |
| What does the file, config or doc actually contain? | Native `read`/`grep` |

While a Gortex localization contract for the task is active, do not route that
task through Serena or native search until it is resolved; afterwards, Serena
handles symbol-level semantics inside the located area. Native `read`/`grep`
covers non-code files (Markdown, YAML, JSON, SQL), untracked paths, and quick
confirmations.

Do not hand-edit `.serena/` tool-managed caches; keep `.serena/project.yml`
under version control.
<!-- serena-gortex-agent-tools:end -->
