// Minimal fake of the Pi ExtensionAPI surface the extension touches, so tests
// drive the real handlers without loading Pi.

import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

type Handler = (event: unknown, ctx: unknown) => unknown;

export interface FakePi {
  api: unknown;
  tools: { name: string }[];
  emit(event: string, payload?: unknown, ctx?: unknown): unknown;
  emitAll(event: string, payload?: unknown, ctx?: unknown): unknown[];
}

export function fakePi(tools: { name: string }[] = []): FakePi {
  const handlers = new Map<string, Handler[]>();
  const api = {
    getAllTools: () => tools.map((tool) => ({ name: tool.name })),
    on: (event: string, handler: Handler) => {
      const list = handlers.get(event) ?? [];
      list.push(handler);
      handlers.set(event, list);
    },
  };
  const emitAll = (event: string, payload?: unknown, ctx?: unknown): unknown[] =>
    (handlers.get(event) ?? []).map((handler) => handler(payload, ctx));
  return {
    api,
    tools,
    emitAll,
    emit: (event, payload, ctx) => emitAll(event, payload, ctx).find((value) => value !== undefined),
  };
}

/** Creates a temp project with the given files; returns its absolute root. */
export function makeProject(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "pi-serena-test-"));
  for (const [relative, content] of Object.entries(files)) {
    resolve(root, relative);
    const absolute = resolve(root, relative);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, content, "utf8");
  }
  return root;
}

export const SERENA_TOOLS = [
  { name: "mcp__serena__initial_instructions" },
  { name: "mcp__serena__serena_repl" },
  { name: "mcp__serena__activate_project" },
];

export const TS_PROJECT = {
  ".serena/project.yml": "project_name: demo\nlanguage_servers:\n- typescript\n",
  "src/app.ts": "export const app = 1;\n",
  "src/readme.md": "# demo\n",
  "docs/notes.txt": "notes\n",
};

export function toolCall(toolName: string, input: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return { type: "tool_call", toolName, input, toolCallId: `${toolName}-1`, ...extra };
}

export function toolResult(
  toolName: string,
  input: Record<string, unknown>,
  isError = false,
  extra: Record<string, unknown> = {},
) {
  return {
    type: "tool_result",
    toolName,
    input,
    isError,
    toolCallId: `${toolName}-1`,
    content: [{ type: "text", text: "ok" }],
    ...extra,
  };
}

export function textOf(result: unknown): string {
  const content = (result as { content?: { type: string; text?: string }[] })?.content ?? [];
  return content.map((block) => block.text ?? "").join("\n");
}
