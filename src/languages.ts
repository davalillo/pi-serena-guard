// Serena language server ids mapped to the file extensions the guard
// recognizes.
//
// An id that is not listed here resolves to no extensions: the guard never
// guesses and never blocks on an unknown language. Variants such as
// `typescript_tsgo` or `python_basedpyright` resolve through their family
// prefix before an exact miss.

export const LANGUAGE_EXTENSIONS: Record<string, readonly string[]> = {
  bash: [".sh", ".bash"],
  c: [".c", ".h"],
  clojure: [".clj", ".cljs", ".cljc"],
  cpp: [".c", ".h", ".cc", ".hh", ".cpp", ".hpp", ".cxx", ".hxx"],
  csharp: [".cs"],
  css: [".css"],
  dart: [".dart"],
  deno: [".ts", ".tsx"],
  elixir: [".ex", ".exs"],
  erlang: [".erl", ".hrl"],
  go: [".go"],
  haskell: [".hs"],
  html: [".html", ".htm"],
  java: [".java"],
  javascript: [".js", ".jsx", ".mjs", ".cjs"],
  json: [".json"],
  kotlin: [".kt", ".kts"],
  lua: [".lua"],
  markdown: [".md", ".markdown"],
  nix: [".nix"],
  php: [".php"],
  powershell: [".ps1", ".psm1", ".psd1"],
  python: [".py", ".pyi"],
  r: [".r"],
  ruby: [".rb"],
  rust: [".rs"],
  scala: [".scala", ".sc"],
  scss: [".scss", ".sass", ".css"],
  sql: [".sql"],
  svelte: [".svelte"],
  swift: [".swift"],
  toml: [".toml"],
  typescript: [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"],
  vue: [".vue"],
  yaml: [".yml", ".yaml"],
  zig: [".zig"],
};

// Language server ids whose language has no symbol-editing surface: the file is
// one text, so a native write is the cheapest correct edit. The guard leaves
// these files native even when the project declares their server.
export const SYMBOLLESS_SERVERS: ReadonlySet<string> = new Set([
  "css",
  "html",
  "json",
  "markdown",
  "sql",
  "toml",
  "yaml",
]);

/** Extensions of a Serena language server id, or undefined for an unknown id. */
export function extensionsForServer(server: string): readonly string[] | undefined {
  const exact = LANGUAGE_EXTENSIONS[server];
  if (exact !== undefined) return exact;
  const family = server.split("_")[0] ?? server;
  return LANGUAGE_EXTENSIONS[family];
}

/** Whether a Serena language server id is one the guard routes to Serena. */
export function servesSymbols(server: string): boolean {
  const family = server.split("_")[0] ?? server;
  if (SYMBOLLESS_SERVERS.has(server) || SYMBOLLESS_SERVERS.has(family)) return false;
  return extensionsForServer(server) !== undefined;
}
