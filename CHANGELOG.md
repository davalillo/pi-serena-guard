# Changelog

## [Unreleased]

- Leave languages with no symbol-editing surface (`markdown`, `json`, `yaml`,
  `toml`, `html`, `css`, `sql`) native: their Serena server no longer marks
  their files as served, so native `write`/`edit`/`read`, shell edits and
  symbol guidance no longer apply to them.
- Guide shell readers of a served file (`cat`, `head`, `tail`, `sed` without
  `-i`, `awk`, `nl`, `less`, `more`) back to symbol reads (R9, guide only).
  Redirections, heredocs and command substitutions produce no decision, and
  shell `grep` stays silent.

## [0.1.0]

- Route operations on code served by Serena through Serena: block native
  `write`/`edit`, `read` before `initial_instructions`, and unambiguous
  in-place shell edits; guide whole-file reads, diagnostics, `rm`, `grep` and
  shell renames. Fail open when Serena is not mounted or the project
  configuration is unreadable.
- Session reminder for `initial_instructions` and bootstrap tracking per
  session, including nested codemode calls.
