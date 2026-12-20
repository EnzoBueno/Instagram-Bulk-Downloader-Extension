import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildDistribution,
  RUNTIME_FILE_MAP,
} from "../scripts/build-dist.mjs";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const distributionRoot = path.join(repositoryRoot, "dist");

function listFiles(directory, relativeDirectory = "") {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const relativePath = relativeDirectory
      ? `${relativeDirectory}/${entry.name}`
      : entry.name;
    if (entry.isDirectory()) {
      files.push(...listFiles(path.join(directory, entry.name), relativePath));
    } else {
      files.push(relativePath);
    }
  }
  return files.sort();
}

test("copy-only build validates and replaces the exact runtime distribution", async () => {
  const obsoletePath = path.join(distributionRoot, "obsolete-build-file.tmp");
  mkdirSync(distributionRoot, { recursive: true });
  writeFileSync(obsoletePath, "must be removed");

  const result = await buildDistribution(repositoryRoot);

  const expectedFiles = RUNTIME_FILE_MAP
    .map(({ destination }) => destination)
    .sort();
  assert.equal(result.directory, distributionRoot);
  assert.equal(result.fileCount, expectedFiles.length);
  assert.deepEqual(listFiles(distributionRoot), expectedFiles);
  assert.equal(existsSync(obsoletePath), false);

  for (const forbiddenPath of [
    "node_modules",
    "tests",
    "scripts",
    ".git",
    "AGENTS.md",
    "ARCHITECTURE.md",
    "TODO.md",
    "package.json",
    "package-lock.json",
    "_locales/.DS_Store",
    "src/.DS_Store",
  ]) {
    assert.ok(!expectedFiles.includes(forbiddenPath), `${forbiddenPath} is not packaged`);
  }

  assert.deepEqual(
    readFileSync(path.join(distributionRoot, "manifest.json")),
    readFileSync(path.join(repositoryRoot, "manifest.json")),
  );
});
