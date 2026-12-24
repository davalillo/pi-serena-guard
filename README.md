# pi-serena-guard

Pi extension that makes Serena the required path for operations on code its
language servers serve.

Status: **operation routing implemented (0.1.0)**, covered by `npm run check`
(typecheck and 32 tests) and verified live in Pi sessions loaded with `pi -e`
against a scratch typescript project: blocks for R1, R2 and R3, guidance for R4
to R9, and silence for shell `grep` (X2).

## Purpose

Serena is mounted and answers, yet the agent still works on served code with
native tools that Serena covers better or more safely. This package closes that
gap:

- route served-code operations to Serena, with the exact matrix of what blocks,
  what only guides, and what stays native in
  [docs/operation-routing.md](docs/operation-routing.md);
- block native `write`/`edit` on files whose extension belongs to a language
  server listed in the enclosing `.serena/project.yml`, and block `read` of
  those files until `initial_instructions` has run in the session;
- leave languages with no symbol-editing surface (`markdown`, `json`, `yaml`,
  `toml`, `html`, `css`, `sql`) native even when the project declares their
  server;
- inject a short session-start reminder (`initial_instructions` first) and
  track whether bootstrap happened;
- guide shell readers of served code (`cat`, `head`, `tail`, `sed -n`, `awk`,
  `nl`, `less`, `more`) back to symbol reads, without blocking them;
- fail open: unknown languages, unreadable YAML, or unmounted Serena tools
  never block;
- leave everything else (`.csproj`, `.slnx`, `.md`, `.sh`, ...) native.

Serena is mounted and owned by the user's Pi configuration, including a custom
launcher for languages whose language server is not upstream. This package
never starts, validates, or re-registers the server.

See [docs/prior-art.md](docs/prior-art.md) for the existing Pi/Serena packages
evaluated before building this and what they do and do not cover.

## Installation

From npm:

```bash
pi install npm:pi-serena-guard
```

Or load a local checkout for one session:

```bash
pi -e /path/to/pi-serena-guard
```

Because this package supersedes the minimal global guard at
`~/.pi/agent/extensions/serena-edit-guard.ts`, remove that entry first so both
guards do not block the same edit.

## License

Apache-2.0. See [LICENSE](LICENSE).
