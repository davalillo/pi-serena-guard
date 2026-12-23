// Identifying a mounted Serena server from Pi's tool list.
//
// Serena always exposes a tool whose bare name is `initial_instructions`,
// whatever its agent interface (REPL or individual tools) and whatever name the
// user gave the server in mcp.json. The namespace is everything before that
// name, so tool names stay correct without hardcoding `serena`.

const INITIAL_INSTRUCTIONS = "initial_instructions";

/** A tool's name within its server: everything after the last `__`. */
export function bareToolName(toolName: string): string {
  const marker = toolName.lastIndexOf("__");
  return marker === -1 ? toolName : toolName.slice(marker + 2);
}

/** The tool namespace of the mounted Serena server, or "" when none is mounted. */
export function serenaNamespace(tools: readonly { name?: string }[]): string {
  for (const tool of tools) {
    const name = String(tool?.name ?? "");
    if (bareToolName(name) !== INITIAL_INSTRUCTIONS) continue;
    if (!name.includes("__")) continue;
    return name.slice(0, name.length - INITIAL_INSTRUCTIONS.length);
  }
  return "";
}

/** Serena's individual edit tools; the REPL is Serena's other editing surface. */
export const SERENA_EDIT_TOOLS: ReadonlySet<string> = new Set([
  "replace_symbol_body",
  "insert_after_symbol",
  "insert_before_symbol",
  "replace_content",
  "replace_in_files",
]);

/** Whether a Serena tool call is an edit, in either Serena surface. */
export function isSerenaEditCall(toolName: string): boolean {
  const bare = bareToolName(toolName);
  return bare === "serena_repl" || SERENA_EDIT_TOOLS.has(bare);
}
