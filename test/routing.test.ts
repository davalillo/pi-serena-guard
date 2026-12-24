import test from "node:test";
import assert from "node:assert/strict";
import registerPiSerena from "../src/index.ts";
import { SERENA_TOOLS, TS_PROJECT, fakePi, makeProject, textOf, toolCall, toolResult } from "./fake-pi.ts";

function setup(tools = SERENA_TOOLS, files: Record<string, string> = TS_PROJECT) {
  const root = makeProject(files);
  const fake = fakePi(tools);
  registerPiSerena(fake.api as never);
  const ctx = { cwd: root };
  const call = (toolName: string, input: Record<string, unknown>, extra?: Record<string, unknown>) =>
    fake.emit("tool_call", toolCall(toolName, input, extra), ctx);
  const result = (toolName: string, input: Record<string, unknown>, extra?: Record<string, unknown>) =>
    fake.emit("tool_result", toolResult(toolName, input, false, extra), ctx);
  const resultError = (toolName: string, input: Record<string, unknown>, extra?: Record<string, unknown>) =>
    fake.emit("tool_result", toolResult(toolName, input, true, extra), ctx);
  const bootstrap = () => {
    fake.emit("tool_call", toolCall("mcp__serena__initial_instructions", {}), ctx);
    fake.emit("tool_result", toolResult("mcp__serena__initial_instructions", {}), ctx);
  };
  return { root, fake, ctx, call, result, resultError, bootstrap };
}

test("R1 blocks native edit and write of a served file, and leaves others alone", () => {
  const { call } = setup();
  const edit = call("edit", { path: "src/app.ts", edits: [] }) as { block?: boolean; reason?: string };
  assert.equal(edit.block, true);
  assert.match(edit.reason ?? "", /src\/app\.ts/);
  assert.match(edit.reason ?? "", /Serena/);
  const write = call("write", { path: "src/app.ts", content: "x" }) as { block?: boolean };
  assert.equal(write.block, true);
  assert.equal(call("edit", { path: "src/readme.md", edits: [] }), undefined);
  assert.equal(call("write", { path: "docs/notes.txt", content: "x" }), undefined);
  assert.equal(call("edit", { path: "/tmp/elsewhere.ts", edits: [] }), undefined);
});

test("R2 blocks served-code reads until bootstrap succeeds, and rejects failed bootstrap", () => {
  const { fake, ctx, call, bootstrap } = setup();
  const blocked = call("read", { path: "src/app.ts" }) as { block?: boolean; reason?: string };
  assert.equal(blocked.block, true);
  assert.match(blocked.reason ?? "", /mcp__serena__initial_instructions/);
  assert.equal(call("read", { path: "src/readme.md" }), undefined);

  // A failed bootstrap attempt does not unblock.
  fake.emit("tool_call", toolCall("mcp__serena__initial_instructions", {}), ctx);
  fake.emit("tool_result", toolResult("mcp__serena__initial_instructions", {}, true), ctx);
  assert.equal((call("read", { path: "src/app.ts" }) as { block?: boolean }).block, true);

  bootstrap();
  assert.equal(call("read", { path: "src/app.ts" }), undefined);
});

test("R3 blocks unambiguous in-place shell edits of served files only", () => {
  const { call } = setup();
  const blocked = call("bash", { command: "sed -i 's/a/b/' src/app.ts" }) as { block?: boolean; reason?: string };
  assert.equal(blocked.block, true);
  assert.match(blocked.reason ?? "", /src\/app\.ts/);
  assert.equal((call("bash", { command: "perl -pi -e 's/a/b/' src/app.ts" }) as { block?: boolean }).block, true);
  assert.equal(call("bash", { command: "sed -i 's/a/b/' src/readme.md" }), undefined);
  assert.equal(call("bash", { command: "sed 's/a/b/' src/app.ts" }), undefined);
  assert.equal(call("bash", { command: "ls -la" }), undefined);
});

test("R4 guides a whole-file read of served code after bootstrap", () => {
  const { call, result, bootstrap } = setup();
  bootstrap();
  call("read", { path: "src/app.ts" });
  assert.match(textOf(result("read", { path: "src/app.ts" })), /get_symbols_overview/);
  call("read", { path: "src/app.ts", offset: 0, limit: 10 });
  assert.equal(result("read", { path: "src/app.ts", offset: 0, limit: 10 }), undefined);
  assert.equal(result("read", { path: "src/readme.md" }), undefined);
});

test("R5 appends the diagnostics reminder after a successful Serena edit, in either surface", () => {
  const { call, result, resultError } = setup();
  call("mcp__serena__serena_repl", { code: "..." });
  assert.match(textOf(result("mcp__serena__serena_repl", { code: "..." })), /get_diagnostics_for_file/);
  assert.match(textOf(result("mcp__serena__replace_symbol_body", {})), /get_diagnostics_for_file/);
  assert.equal(resultError("mcp__serena__serena_repl", {}), undefined);
});

test("R6 guides rm of a served file and stays silent for other files", () => {
  const { call, result } = setup();
  assert.equal(call("bash", { command: "rm src/app.ts" }), undefined);
  assert.match(textOf(result("bash", { command: "rm src/app.ts" })), /safe_delete_symbol/);
  assert.equal(result("bash", { command: "rm docs/notes.txt" }), undefined);
});

test("R7 guides grep over served code without blocking, and narrows with path and glob", () => {
  const { call, result } = setup();
  assert.equal(call("grep", { pattern: "app" }), undefined);
  assert.match(textOf(result("grep", { pattern: "app" })), /find_symbol/);
  assert.match(textOf(result("grep", { pattern: "app", path: "src/app.ts" })), /find_symbol/);
  assert.equal(result("grep", { pattern: "app", glob: "*.md" }), undefined);
  assert.equal(result("grep", { pattern: "app", path: "src/readme.md" }), undefined);
});

test("R8 guides shell renames of served files", () => {
  const { result } = setup();
  assert.match(textOf(result("bash", { command: "mv src/app.ts src/renamed.ts" })), /rename_symbol/);
  assert.equal(result("bash", { command: "mv src/readme.md src/notes.md" }), undefined);
});

test("X operations and unrelated tools produce no decisions", () => {
  const { call, result, bootstrap } = setup();
  bootstrap();
  const cases: [string, Record<string, unknown>][] = [
    ["ls", { path: "." }],
    ["find", { pattern: "**/*.ts" }],
    ["todo", {}],
  ];
  for (const [tool, input] of cases) {
    assert.equal(call(tool, input), undefined, `tool_call ${tool}`);
    assert.equal(result(tool, input), undefined, `tool_result ${tool}`);
  }
});

test("nested calls: blocks reach the script and guidance reaches the root result", () => {
  const { fake, ctx } = setup();
  fake.emit("tool_call", toolCall("codemode", { code: "..." }, { toolCallId: "c1" }), ctx);
  const nestedBlock = fake.emit(
    "tool_call",
    toolCall("bash", { command: "sed -i 's/a/b/' src/app.ts" }, { toolCallId: "c1/2", parentToolCallId: "c1" }),
    ctx,
  ) as { block?: boolean };
  assert.equal(nestedBlock.block, true);

  const nestedResult = fake.emit(
    "tool_result",
    toolResult("grep", { pattern: "app" }, false, { toolCallId: "c1/3", parentToolCallId: "c1" }),
    ctx,
  );
  assert.equal(nestedResult, undefined);

  const rootResult = fake.emit("tool_result", toolResult("codemode", {}, false, { toolCallId: "c1" }), ctx);
  assert.match(textOf(rootResult), /find_symbol/);
});

test("the session reminder is emitted once per session and resets on session_start", () => {
  const { fake, ctx, bootstrap } = setup();
  const first = fake.emit("before_agent_start", {}, ctx) as { message?: { customType?: string; content?: string } };
  assert.equal(first?.message?.customType, "pi-serena-guard");
  assert.match(String(first?.message?.content), /initial_instructions/);
  assert.equal(fake.emit("before_agent_start", {}, ctx), undefined);

  fake.emit("session_start", { reason: "reload" }, ctx);
  const again = fake.emit("before_agent_start", {}, ctx) as { message?: { content?: string } };
  assert.match(String(again?.message?.content), /initial_instructions/);

  fake.emit("session_start", { reason: "reload" }, ctx);
  bootstrap();
  assert.equal(fake.emit("before_agent_start", {}, ctx), undefined);
});

test("detection and bootstrap work with a custom Serena server name", () => {
  const tools = [
    { name: "mcp__serena-mql__initial_instructions" },
    { name: "mcp__serena-mql__serena_repl" },
  ];
  const { fake, ctx, call } = setup(tools);
  const blocked = call("read", { path: "src/app.ts" }) as { block?: boolean; reason?: string };
  assert.equal(blocked.block, true);
  assert.match(blocked.reason ?? "", /mcp__serena-mql__initial_instructions/);

  fake.emit("tool_call", toolCall("mcp__serena-mql__initial_instructions", {}), ctx);
  fake.emit("tool_result", toolResult("mcp__serena-mql__initial_instructions", {}), ctx);
  assert.equal(call("read", { path: "src/app.ts" }), undefined);
});

test("fails open when Serena is not mounted", () => {
  const { fake, ctx, call, result } = setup([]);
  assert.equal(call("edit", { path: "src/app.ts", edits: [] }), undefined);
  assert.equal(call("read", { path: "src/app.ts" }), undefined);
  assert.equal(call("bash", { command: "sed -i 's/a/b/' src/app.ts" }), undefined);
  assert.equal(result("grep", { pattern: "app" }), undefined);
  assert.equal(fake.emit("before_agent_start", {}, ctx), undefined);
});

test("fails open when the project configuration is unreadable", () => {
  const root = makeProject({ ".serena/project.yml": "not: [valid", "src/app.ts": "x" });
  const fake = fakePi(SERENA_TOOLS);
  registerPiSerena(fake.api as never);
  assert.equal(fake.emit("tool_call", toolCall("edit", { path: "src/app.ts", edits: [] }), { cwd: root }), undefined);
});

test("a symbolless language stays native even when its server is declared", () => {
  const { call, result } = setup(SERENA_TOOLS, {
    ".serena/project.yml": "language_servers:\n- csharp\n- markdown\n",
    "src/app.cs": "class A {}\n",
    "docs/readme.md": "# demo\n",
  });
  assert.equal(call("write", { path: "docs/readme.md", content: "# x\n" }), undefined);
  assert.equal(call("edit", { path: "docs/readme.md", edits: [] }), undefined);
  assert.equal(call("read", { path: "docs/readme.md" }), undefined);
  assert.equal(call("bash", { command: "cat > docs/readme.md <<'EOF'\n# x\nEOF" }), undefined);
  assert.equal(call("bash", { command: "sed -i 's/a/b/' docs/readme.md" }), undefined);
  assert.equal(result("read", { path: "docs/readme.md" }), undefined);
  assert.equal(result("bash", { command: "rm docs/readme.md" }), undefined);
  assert.equal(result("bash", { command: "mv docs/readme.md docs/other.md" }), undefined);
  assert.equal(result("grep", { pattern: "demo", path: "docs/readme.md" }), undefined);

  const blocked = call("edit", { path: "src/app.cs", edits: [] }) as { block?: boolean };
  assert.equal(blocked.block, true);
});

test("grep stays silent when the project declares only symbolless servers", () => {
  const { result } = setup(SERENA_TOOLS, {
    ".serena/project.yml": "language_servers:\n- markdown\n- json\n",
    "docs/readme.md": "# demo\n",
    "config/app.json": "{}\n",
  });
  assert.equal(result("grep", { pattern: "demo" }), undefined);
});

test("R9 guides a shell reader of a served file without blocking, and stays silent otherwise", () => {
  const { call, result } = setup();
  assert.equal(call("bash", { command: "cat src/app.ts" }), undefined);
  const guided = textOf(result("bash", { command: "cat src/app.ts" }));
  assert.match(guided, /src\/app\.ts/);
  assert.match(guided, /get_symbols_overview/);
  assert.match(textOf(result("bash", { command: "sed -n '1,20p' src/app.ts" })), /find_symbol/);
  assert.match(textOf(result("bash", { command: "head -n 5 src/app.ts | cat" })), /src\/app\.ts/);
  assert.equal(result("bash", { command: "cat docs/notes.txt" }), undefined);
  assert.equal(result("bash", { command: "cat src/readme.md" }), undefined);
  assert.equal(result("bash", { command: "grep -n app src/app.ts" }), undefined);
  assert.equal(result("bash", { command: "sed -i 's/a/b/' src/app.ts" }), undefined);
});
