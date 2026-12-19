import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));
const auditScript = path.join(repositoryRoot, "scripts", "audit-renames.mjs");

function createAuditFixture(
  t,
  baselineSource,
  workingSource,
  fileName = "sample.js",
) {
  const cwd = mkdtempSync(path.join(os.tmpdir(), "audit-renames-"));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  execFileSync("git", ["init", "-q", cwd]);
  execFileSync("git", ["-C", cwd, "config", "user.name", "Audit Test"]);
  execFileSync("git", ["-C", cwd, "config", "user.email", "audit@example.test"]);
  execFileSync("git", ["-C", cwd, "config", "core.autocrlf", "false"]);
  mkdirSync(path.join(cwd, "src"));
  const sourcePath = path.join(cwd, "src", fileName);
  writeFileSync(sourcePath, baselineSource);
  execFileSync("git", ["-C", cwd, "add", `src/${fileName}`]);
  execFileSync("git", ["-C", cwd, "commit", "-qm", "baseline"]);
  writeFileSync(sourcePath, workingSource);
  return cwd;
}

function runAudit(cwd, ...arguments_) {
  return spawnSync(process.execPath, [auditScript, ...arguments_], {
    cwd,
    encoding: "utf8",
  });
}

test("accepts a pure, scope-preserving identifier rename", (t) => {
  const cwd = createAuditFixture(
    t,
    "const originalName = 3;\nglobalThis.result = originalName;\n",
    "const reconstructedName = 3;\nglobalThis.result = reconstructedName;\n",
  );
  const result = runAudit(cwd, "src/sample.js");

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /audit passed: 1 file/);
});

test("parses module source files used by extension entry points", (t) => {
  const cwd = createAuditFixture(
    t,
    'import { originalName } from "./dep.js";\nconst result = await Promise.resolve(originalName);\nglobalThis.result = result;\n',
    'import { originalName as reconstructedName } from "./dep.js";\nconst result = await Promise.resolve(reconstructedName);\nglobalThis.result = result;\n',
    "sample.mjs",
  );
  const result = runAudit(cwd, "src/sample.mjs");

  assert.equal(result.status, 0, result.stderr);
});

test("rejects a missed reference after a declaration rename", (t) => {
  const cwd = createAuditFixture(
    t,
    "const originalName = 3;\nglobalThis.result = originalName;\n",
    "const reconstructedName = 3;\nglobalThis.result = originalName;\n",
  );
  const result = runAudit(cwd, "--base", "HEAD", "src/sample.js");

  assert.equal(result.status, 1);
  assert.match(result.stderr, /newly unresolved reference "originalName"/);
  assert.match(result.stderr, /structural equivalence failed/);
});

test("rejects a rename that changes a reference through variable shadowing", (t) => {
  const cwd = createAuditFixture(
    t,
    "let outerName = 1;\nfunction read() {\n  let innerName = 2;\n  return outerName + innerName;\n}\n",
    "let innerName = 1;\nfunction read() {\n  let innerName = 2;\n  return innerName + innerName;\n}\n",
  );
  const result = runAudit(cwd, "src/sample.js");

  assert.equal(result.status, 1);
  assert.match(result.stderr, /identifier binding changed at line/);
});
