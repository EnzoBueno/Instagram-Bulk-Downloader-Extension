#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as eslintScope from "eslint-scope";
import * as espree from "espree";

const IGNORED_PREFIXES = [
  "assets/",
  "ffmpeg/",
  "injects/assets/",
  "scripts/",
  "tests/",
];
const IGNORED_FILES = new Set(["injects/vendors.js"]);
const OMITTED_AST_KEYS = new Set([
  "comments",
  "end",
  "loc",
  "range",
  "start",
  "tokens",
]);

function isJavaScriptPath(filePath) {
  return /\.(?:c|m)?js$/i.test(filePath.replaceAll("\\", "/"));
}

function isDefaultSourceFile(filePath) {
  const normalizedPath = filePath.replaceAll("\\", "/");
  return (
    isJavaScriptPath(normalizedPath) &&
    !IGNORED_PREFIXES.some((prefix) => normalizedPath.startsWith(prefix)) &&
    !IGNORED_FILES.has(normalizedPath)
  );
}

function git(cwd, args, encoding = "utf8") {
  return execFileSync("git", args, {
    cwd,
    encoding,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function listGitPaths(cwd, args) {
  const output = git(cwd, args);
  return output.split("\0").filter(Boolean);
}

function collectNodePaths(root) {
  const nodePaths = new Map();
  const nodeLocationsByPath = new Map();
  const visit = (node, nodePath) => {
    if (!node || typeof node !== "object" || typeof node.type !== "string")
      return;
    nodePaths.set(node, nodePath);
    if (node.loc)
      nodeLocationsByPath.set(
        nodePath,
        `${node.loc.start.line}:${node.loc.start.column}`,
      );
    for (const [key, value] of Object.entries(node)) {
      if (OMITTED_AST_KEYS.has(key)) continue;
      if (Array.isArray(value)) {
        value.forEach((child, index) => visit(child, `${nodePath}.${key}[${index}]`));
      } else {
        visit(value, `${nodePath}.${key}`);
      }
    }
  };
  visit(root, "Program");
  return { nodeLocationsByPath, nodePaths };
}

function analyzeSource(source, filePath) {
  let ast;
  let sourceType = /\.mjs(?:\s+\([^)]*\))?$/i.test(filePath)
    ? "module"
    : "script";
  const parseOptions = (type) => ({
    ecmaVersion: "latest",
    ecmaFeatures: { ...(type === "script" ? { globalReturn: true } : {}), jsx: true },
    loc: true,
    range: true,
    sourceType: type,
  });
  try {
    ast = espree.parse(source, parseOptions(sourceType));
  } catch (error) {
    if (!error.message.includes("may appear only with 'sourceType: module'")) {
      const location =
        error.lineNumber == null
          ? ""
          : `:${error.lineNumber}:${error.column == null ? 1 : error.column}`;
      throw new Error(`${filePath}${location}: parse failed: ${error.message}`);
    }
    sourceType = "module";
    try {
      ast = espree.parse(source, parseOptions(sourceType));
    } catch (moduleError) {
      const location =
        moduleError.lineNumber == null
          ? ""
          : `:${moduleError.lineNumber}:${moduleError.column == null ? 1 : moduleError.column}`;
      throw new Error(
        `${filePath}${location}: parse failed: ${moduleError.message}`,
      );
    }
  }

  const { nodeLocationsByPath, nodePaths } = collectNodePaths(ast);
  let scopeManager;
  try {
    scopeManager = eslintScope.analyze(ast, {
      childVisitorKeys: espree.VisitorKeys,
      ecmaVersion: 2022,
      ignoreEval: true,
      optimistic: true,
      sourceType,
    });
  } catch (error) {
    throw new Error(`${filePath}: scope analysis failed: ${error.message}`);
  }

  const bindingByIdentifier = new Map();
  const bindingLocations = new Map();
  const unresolvedReferences = [];
  for (const scope of scopeManager.scopes) {
    scope.variables.forEach((variable, variableIndex) => {
      const declarationIdentifier = variable.identifiers
        .slice()
        .sort((left, right) =>
          nodePaths.get(left).localeCompare(nodePaths.get(right)),
        )[0];
      const declarationPath = declarationIdentifier
        ? nodePaths.get(declarationIdentifier)
        : null;
      const bindingId =
        declarationPath ??
        `implicit-binding-${nodePaths.get(scope.block)}-${variableIndex}-${variable.name}`;
      if (declarationIdentifier) {
        const { line, column } = declarationIdentifier.loc.start;
        bindingLocations.set(bindingId, `${line}:${column}`);
      }
      for (const identifier of variable.identifiers)
        bindingByIdentifier.set(identifier, bindingId);
      for (const reference of variable.references)
        bindingByIdentifier.set(reference.identifier, bindingId);
    });
    for (const reference of scope.references) {
      if (reference.resolved) continue;
      const identifierPath = nodePaths.get(reference.identifier);
      unresolvedReferences.push({
        name: reference.identifier.name,
        path: identifierPath,
        location: `${reference.identifier.loc.start.line}:${reference.identifier.loc.start.column}`,
      });
    }
  }

  const normalize = (node, parent = null, parentKey = null) => {
    if (Array.isArray(node))
      return node.map((child) => normalize(child, parent, parentKey));
    if (!node || typeof node !== "object") return node;

    const normalized = {};
    for (const [key, value] of Object.entries(node)) {
      if (OMITTED_AST_KEYS.has(key)) continue;
      const propertyName =
        (parent?.type === "ImportSpecifier" && parentKey === "imported") ||
        (parent?.type === "Property" &&
          parentKey === "key" &&
          !parent.computed);
      if (node.type === "Identifier" && key === "name" && !propertyName) {
        const bindingId = bindingByIdentifier.get(node);
        normalized.name = bindingId ? `<${bindingId}>` : value;
      } else {
        normalized[key] = normalize(value, node, key);
      }
    }
    return normalized;
  };

  const bindingPaths = new Map();
  const bindingLocationPaths = new Map();
  for (const [identifier, bindingId] of bindingByIdentifier) {
    const identifierPath = nodePaths.get(identifier);
    if (identifierPath) {
      bindingPaths.set(identifierPath, bindingId);
      bindingLocationPaths.set(
        identifierPath,
        `${identifier.loc.start.line}:${identifier.loc.start.column}`,
      );
    }
  }

  return {
    ast: normalize(ast),
    bindingLocationPaths,
    bindingPaths,
    bindingLocations,
    nodeLocationsByPath,
    unresolvedReferences: unresolvedReferences
      .filter((reference) => reference.path)
      .sort((left, right) => left.path.localeCompare(right.path)),
  };
}

function firstDifference(left, right, currentPath = "Program") {
  if (Object.is(left, right)) return null;
  if (!left || !right || typeof left !== "object" || typeof right !== "object")
    return { path: currentPath, before: left, after: right };
  if (Array.isArray(left) !== Array.isArray(right))
    return { path: currentPath, before: left, after: right };

  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  const allKeys = [...new Set([...leftKeys, ...rightKeys])];
  for (const key of allKeys) {
    if (!(key in left) || !(key in right))
      return { path: `${currentPath}.${key}`, before: left[key], after: right[key] };
    const difference = firstDifference(left[key], right[key], `${currentPath}.${key}`);
    if (difference) return difference;
  }
  return null;
}

function display(value) {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) return String(value);
  return serialized.length > 140 ? `${serialized.slice(0, 137)}...` : serialized;
}

function displayPath(value) {
  return value.length > 160 ? `...${value.slice(-157)}` : value;
}

function compareAnalyses(before, after, filePath) {
  const diagnostics = [];
  const beforeUnresolved = new Set(
    before.unresolvedReferences.map(({ name, path: referencePath }) =>
      JSON.stringify([referencePath, name]),
    ),
  );
  for (const reference of after.unresolvedReferences) {
    if (beforeUnresolved.has(JSON.stringify([reference.path, reference.name])))
      continue;
    diagnostics.push(
      `${filePath}: newly unresolved reference "${reference.name}" at line ${reference.location} (${displayPath(reference.path)})`,
    );
  }

  const bindingLocations = new Set([
    ...before.bindingPaths.keys(),
    ...after.bindingPaths.keys(),
  ]);
  for (const bindingPath of bindingLocations) {
    const oldBinding = before.bindingPaths.get(bindingPath);
    const newBinding = after.bindingPaths.get(bindingPath);
    if (oldBinding === newBinding) continue;
    const sourceLocation =
      after.bindingLocationPaths.get(bindingPath) ??
      before.bindingLocationPaths.get(bindingPath) ??
      "unknown";
    diagnostics.push(
      `${filePath}: identifier binding changed at line ${sourceLocation} (${displayPath(bindingPath)}; baseline declaration ${before.bindingLocations.get(oldBinding) ?? "unbound"} -> working declaration ${after.bindingLocations.get(newBinding) ?? "unbound"})`,
    );
  }

  const difference = firstDifference(before.ast, after.ast);
  if (difference) {
    let astPath = difference.path.replace(/\.(\d+)(?=\.|$)/g, "[$1]");
    let sourceLocation = after.nodeLocationsByPath.get(astPath);
    while (!sourceLocation && astPath.includes(".")) {
      astPath = astPath.slice(0, astPath.lastIndexOf("."));
      sourceLocation = after.nodeLocationsByPath.get(astPath);
    }
    diagnostics.push(
      `${filePath}: structural equivalence failed${sourceLocation ? ` near line ${sourceLocation}` : ""} at ${displayPath(difference.path)} (baseline ${display(difference.before)}; working tree ${display(difference.after)})`,
    );
  }
  return diagnostics;
}

function parseArguments(args) {
  let baseRef = "HEAD";
  const files = [];
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--help" || argument === "-h")
      return { help: true, baseRef, files };
    if (argument === "--base") {
      if (!args[index + 1]) throw new Error("--base requires a Git commit or ref");
      baseRef = args[++index];
    } else if (argument.startsWith("--base=")) {
      baseRef = argument.slice("--base=".length);
      if (!baseRef) throw new Error("--base requires a Git commit or ref");
    } else if (argument.startsWith("-")) {
      throw new Error(`Unknown option: ${argument}`);
    } else {
      files.push(argument);
    }
  }
  return { baseRef, files, help: false };
}

function usage() {
  return [
    "Usage: node scripts/audit-renames.mjs [--base <commit>] [file ...]",
    "Compare working-tree JavaScript with a Git commit (default: HEAD).",
    "Without file arguments, audits tracked and untracked first-party .js/.mjs/.cjs files.",
  ].join("\n");
}

export function runAudit({ cwd = process.cwd(), baseRef = "HEAD", files = [] } = {}) {
  const baseCommit = git(cwd, [
    "rev-parse",
    "--verify",
    "--end-of-options",
    `${baseRef}^{commit}`,
  ]).trim();
  const baselinePaths = new Set(
    listGitPaths(cwd, ["ls-tree", "-r", "--name-only", "-z", baseCommit]),
  );
  const workingPaths = new Set(
    listGitPaths(cwd, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]),
  );
  const requestedPaths = files.length
    ? files.map((filePath) => filePath.replaceAll("\\", "/"))
    : [...new Set([...baselinePaths, ...workingPaths])].filter(
        isDefaultSourceFile,
      );

  const diagnostics = [];
  let checked = 0;
  for (const filePath of requestedPaths) {
    if (!isJavaScriptPath(filePath)) {
      diagnostics.push(`${filePath}: not an audited JavaScript source path`);
      continue;
    }
    if (!baselinePaths.has(filePath)) {
      diagnostics.push(`${filePath}: missing from baseline commit ${baseCommit.slice(0, 10)}`);
      continue;
    }
    if (!workingPaths.has(filePath)) {
      diagnostics.push(`${filePath}: missing from working tree`);
      continue;
    }

    let baselineSource;
    try {
      baselineSource = git(cwd, ["show", `${baseCommit}:${filePath}`]);
    } catch (error) {
      diagnostics.push(`${filePath}: cannot read baseline source: ${error.message}`);
      continue;
    }

    try {
      const before = analyzeSource(baselineSource, `${filePath} (baseline)`);
      const after = analyzeSource(
        readFileSync(path.resolve(cwd, filePath), "utf8"),
        `${filePath} (working tree)`,
      );
      diagnostics.push(...compareAnalyses(before, after, filePath));
      checked += 1;
    } catch (error) {
      diagnostics.push(error.message);
    }
  }

  return { baseCommit, checked, diagnostics };
}

function main() {
  let options;
  try {
    options = parseArguments(process.argv.slice(2));
    if (options.help) {
      console.log(usage());
      return;
    }
    const result = runAudit(options);
    if (result.diagnostics.length) {
      for (const diagnostic of result.diagnostics) console.error(`FAIL: ${diagnostic}`);
      console.error(
        `Identifier-renaming audit failed: ${result.diagnostics.length} diagnostic(s), ${result.checked} file(s) analyzed against ${result.baseCommit.slice(0, 10)}.`,
      );
      process.exitCode = 1;
      return;
    }
    console.log(
      `Identifier-renaming audit passed: ${result.checked} file(s) analyzed against ${result.baseCommit.slice(0, 10)}.`,
    );
  } catch (error) {
    console.error(`Audit error: ${error.message}`);
    console.error(usage());
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href)
  main();
