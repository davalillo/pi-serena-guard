# Changelog

## [0.1.0]

- Route operations on code served by Serena through Serena: block native
  `write`/`edit`, `read` before `initial_instructions`, and unambiguous
  in-place shell edits; guide whole-file reads, diagnostics, `rm`, `grep` and
  shell renames. Fail open when Serena is not mounted or the project
  configuration is unreadable.
- Session reminder for `initial_instructions` and bootstrap tracking per
  session, including nested codemode calls.
