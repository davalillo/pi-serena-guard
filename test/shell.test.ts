import test from "node:test";
import assert from "node:assert/strict";
import { inPlaceEditTargets, movedTargets, readTargets, removedTargets } from "../src/shell.ts";

test("inPlaceEditTargets finds unambiguous in-place edit forms", () => {
  assert.deepEqual(inPlaceEditTargets("sed -i 's/a/b/' src/app.ts"), ["src/app.ts"]);
  assert.deepEqual(inPlaceEditTargets("sed -i.bak -e 's/a/b/' src/app.ts"), ["src/app.ts"]);
  assert.deepEqual(inPlaceEditTargets("perl -pi -e 's/a/b/' src/app.ts"), ["src/app.ts"]);
  assert.deepEqual(inPlaceEditTargets("perl -i -pe 's/x/y/' a.ts b.ts"), ["a.ts", "b.ts"]);
  assert.deepEqual(inPlaceEditTargets("echo hi > src/app.ts"), ["src/app.ts"]);
  assert.deepEqual(inPlaceEditTargets("echo hi >> src/app.ts"), ["src/app.ts"]);
  assert.deepEqual(inPlaceEditTargets("echo hi | tee src/app.ts"), ["src/app.ts"]);
  assert.deepEqual(inPlaceEditTargets("echo hi | tee -a src/app.ts"), ["src/app.ts"]);
});

test("inPlaceEditTargets splits shell segments", () => {
  assert.deepEqual(inPlaceEditTargets("sed -i 's/a/b/' src/app.ts && npm test"), ["src/app.ts"]);
});

test("inPlaceEditTargets stays silent on read-only or quoted forms", () => {
  assert.deepEqual(inPlaceEditTargets("sed 's/a/b/' src/app.ts"), []);
  assert.deepEqual(inPlaceEditTargets("perl -pe 's/a/b/' src/app.ts"), []);
  assert.deepEqual(inPlaceEditTargets("cat src/app.ts | tee /tmp/log.txt"), ["/tmp/log.txt"]);
  assert.deepEqual(inPlaceEditTargets("git commit -m 'sed -i foo'"), []);
});

test("removedTargets finds rm operands only", () => {
  assert.deepEqual(removedTargets("rm -f src/app.ts"), ["src/app.ts"]);
  assert.deepEqual(removedTargets("rm -rf build && ls"), ["build"]);
  assert.deepEqual(removedTargets("printf 'rm x'"), []);
});

test("movedTargets returns mv operands for both source and destination", () => {
  assert.deepEqual(movedTargets("mv a.ts b.ts"), ["a.ts", "b.ts"]);
  assert.deepEqual(movedTargets("git mv a.ts b.ts"), []);
});

test("readTargets finds unambiguous shell readers of a named file", () => {
  assert.deepEqual(readTargets("cat src/app.ts"), ["src/app.ts"]);
  assert.deepEqual(readTargets("cat okf/PROJECT_STATUS.md okf/questions.md"), [
    "okf/PROJECT_STATUS.md",
    "okf/questions.md",
  ]);
  assert.deepEqual(readTargets("head -n 40 src/app.ts"), ["src/app.ts"]);
  assert.deepEqual(readTargets("tail -c 100 src/app.ts"), ["src/app.ts"]);
  assert.deepEqual(readTargets("sed -n '1,60p' okf/questions.md"), ["okf/questions.md"]);
  assert.deepEqual(readTargets("sed -e '1,5p' src/app.ts"), ["src/app.ts"]);
  assert.deepEqual(readTargets("awk -F: '{print $1}' src/app.ts"), ["src/app.ts"]);
  assert.deepEqual(readTargets("nl -ba src/app.ts"), ["src/app.ts"]);
  assert.deepEqual(readTargets("cat src/app.ts | grep app"), ["src/app.ts"]);
});

test("readTargets stays silent on writes, redirections and unreadable forms", () => {
  assert.deepEqual(readTargets("sed -i 's/a/b/' src/app.ts"), []);
  assert.deepEqual(readTargets("cat > src/app.ts <<'EOF'"), []);
  assert.deepEqual(readTargets("cat <<'EOF'"), []);
  assert.deepEqual(readTargets("cat src/app.ts > /tmp/copy.txt"), []);
  assert.deepEqual(readTargets("echo 'cat src/app.ts'"), []);
  assert.deepEqual(readTargets("grep -n app src/app.ts"), []);
  assert.deepEqual(readTargets("cat"), []);
  assert.deepEqual(readTargets("cat $(ls)"), []);
});
