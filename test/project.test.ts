import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { makeProject } from "./fake-pi.ts";
import { parseLanguageServers, servedLanguage } from "../src/project.ts";

test("parseLanguageServers reads a block list and ignores other keys", () => {
  const text = [
    "# comment",
    'project_name: "demo"',
    "language_servers:",
    "- typescript",
    '- "python"',
    "",
    "tools: []",
  ].join("\n");
  assert.deepEqual(parseLanguageServers(text), ["typescript", "python"]);
});

test("parseLanguageServers reads an inline flow list", () => {
  assert.deepEqual(parseLanguageServers('language_servers: [typescript, "python"]'), ["typescript", "python"]);
});

test("parseLanguageServers distinguishes an empty list from a missing key", () => {
  assert.deepEqual(parseLanguageServers("language_servers: []"), []);
  assert.equal(parseLanguageServers("project_name: demo\n"), undefined);
  assert.equal(parseLanguageServers("language_servers: [typescript"), undefined);
});

test("servedLanguage maps a declared language server to its file extensions", () => {
  const root = makeProject({
    ".serena/project.yml": "language_servers:\n- typescript\n",
    "src/app.ts": "x",
    "src/app.json": "{}",
    "src/app.cs": "x",
  });
  assert.equal(servedLanguage("src/app.ts", root), "typescript");
  assert.equal(servedLanguage("src/app.json", root), undefined);
  assert.equal(servedLanguage("src/app.cs", root), undefined);
  assert.equal(servedLanguage(join(root, "src/app.ts"), root), "typescript");
});

test("servedLanguage accepts language server variants of a known family", () => {
  const root = makeProject({
    ".serena/project.yml": "language_servers:\n- typescript_tsgo\n",
    "src/app.ts": "x",
  });
  assert.equal(servedLanguage("src/app.ts", root), "typescript_tsgo");
});

test("servedLanguage walks up to an enclosing project and rejects outside paths", () => {
  const root = makeProject({
    "repo/.serena/project.yml": "language_servers:\n- python\n",
    "repo/pkg/mod.py": "x",
    "repo/other.txt": "x",
    "outside.ts": "x",
  });
  assert.equal(servedLanguage("pkg/mod.py", join(root, "repo")), "python");
  assert.equal(servedLanguage("../outside.ts", join(root, "repo")), undefined);
  assert.equal(servedLanguage("other.txt", join(root, "repo")), undefined);
});

test("servedLanguage fails open on unreadable or unknown configuration", () => {
  const root = makeProject({
    "garbage/.serena/project.yml": "not: [valid",
    "garbage/src/app.ts": "x",
    "unknown/.serena/project.yml": "language_servers:\n- my_custom_lang\n",
    "unknown/src/app.ts": "x",
    "noconfig/src/app.ts": "x",
  });
  assert.equal(servedLanguage("src/app.ts", join(root, "garbage")), undefined);
  assert.equal(servedLanguage("src/app.ts", join(root, "unknown")), undefined);
  assert.equal(servedLanguage("src/app.ts", join(root, "noconfig")), undefined);
});

test("servedLanguage leaves languages without a symbol-editing surface native", () => {
  const root = makeProject({
    ".serena/project.yml": [
      "language_servers:",
      "- css",
      "- html",
      "- json",
      "- markdown",
      "- sql",
      "- toml",
      "- yaml",
      "- markdown_marksman",
      "- typescript",
      "",
    ].join("\n"),
    "docs/readme.md": "# demo\n",
    "config/app.json": "{}",
    "config/app.yaml": "a: 1\n",
    "config/app.toml": "a = 1\n",
    "web/index.html": "<p>x</p>\n",
    "web/app.css": "a{}\n",
    "db/schema.sql": "select 1;\n",
    "src/app.ts": "x",
  });
  assert.equal(servedLanguage("docs/readme.md", root), undefined);
  assert.equal(servedLanguage("config/app.json", root), undefined);
  assert.equal(servedLanguage("config/app.yaml", root), undefined);
  assert.equal(servedLanguage("config/app.toml", root), undefined);
  assert.equal(servedLanguage("web/index.html", root), undefined);
  assert.equal(servedLanguage("web/app.css", root), undefined);
  assert.equal(servedLanguage("db/schema.sql", root), undefined);
  assert.equal(servedLanguage("src/app.ts", root), "typescript");
});
