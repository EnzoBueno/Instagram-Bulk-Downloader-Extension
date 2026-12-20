#!/usr/bin/env node

import { createHash } from "node:crypto";
import {
  copyFileSync,
  createReadStream,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPOSITORY_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const DIST_DIRECTORY_NAME = "dist";

const LOCALE_DIRECTORIES = [
  "am",
  "ar",
  "bg",
  "bn",
  "ca",
  "cs",
  "da",
  "de",
  "el",
  "en",
  "en_GB",
  "en_US",
  "es",
  "es_419",
  "et",
  "fa",
  "fi",
  "fil",
  "fr",
  "gu",
  "he",
  "hi",
  "hr",
  "hu",
  "id",
  "it",
  "ja",
  "kn",
  "ko",
  "lt",
  "lv",
  "ml",
  "mr",
  "ms",
  "nl",
  "no",
  "pl",
  "pt_BR",
  "pt_PT",
  "ro",
  "ru",
  "sk",
  "sl",
  "sr",
  "sv",
  "sw",
  "ta",
  "te",
  "th",
  "tr",
  "uk",
  "vi",
  "zh_CN",
  "zh_TW",
];

const ROOT_RUNTIME_FILES = [
  "manifest.json",
  "service-worker-loader.js",
  "assets/const-DewCs8rR.js",
  "assets/index-C1oC9I1t.js",
  "assets/index-D1RQGaBl.js",
  "assets/index-Dqj_r7T2.css",
  "assets/index.html-BIQJl0Rs.js",
  "assets/index.html-DwAgYr4P.js",
  "assets/index.ts-BYWds_Pm.js",
  "assets/index.ts-loader-CPLeSQV3.js",
  "assets/index.ts-qnr4TIc5.js",
  "ffmpeg/ffmpeg-core.js",
  "ffmpeg/ffmpeg-core.wasm",
  "injects/assets/worker-CE5Z2-v2.js",
  "injects/index.css",
  "injects/index.js",
  "injects/proxy.js",
  "injects/vendors.js",
  "src/assets/logo/favicon-128.png",
  "src/assets/logo/favicon-16.png",
  "src/assets/logo/favicon-19.png",
  "src/assets/logo/favicon-32.png",
  "src/assets/logo/favicon-38.png",
  "src/assets/logo/favicon-48.png",
  "src/pages/options/index.html",
  "src/pages/popup/index.html",
];

export const RUNTIME_FILE_MAP = Object.freeze([
  ...ROOT_RUNTIME_FILES.map((source) =>
    Object.freeze({ source, destination: source }),
  ),
  ...LOCALE_DIRECTORIES.map((locale) => {
    const source = `_locales/${locale}/messages.json`;
    return Object.freeze({ source, destination: source });
  }),
]);

const KNOWN_RUNTIME_DEPENDENCIES = [
  {
    importer: "service-worker-loader.js",
    reference: "./assets/index.ts-qnr4TIc5.js",
    target: "assets/index.ts-qnr4TIc5.js",
  },
  {
    importer: "assets/index.ts-loader-CPLeSQV3.js",
    reference: "assets/index.ts-BYWds_Pm.js",
    target: "assets/index.ts-BYWds_Pm.js",
  },
  {
    importer: "assets/index.ts-BYWds_Pm.js",
    reference: "./const-DewCs8rR.js",
    target: "assets/const-DewCs8rR.js",
  },
  {
    importer: "assets/index.ts-qnr4TIc5.js",
    reference: "./index-C1oC9I1t.js",
    target: "assets/index-C1oC9I1t.js",
  },
  {
    importer: "assets/index.ts-qnr4TIc5.js",
    reference: "./const-DewCs8rR.js",
    target: "assets/const-DewCs8rR.js",
  },
  {
    importer: "assets/index.html-DwAgYr4P.js",
    reference: "./index-D1RQGaBl.js",
    target: "assets/index-D1RQGaBl.js",
  },
  {
    importer: "assets/index.html-DwAgYr4P.js",
    reference: "./index-C1oC9I1t.js",
    target: "assets/index-C1oC9I1t.js",
  },
  {
    importer: "assets/index.html-DwAgYr4P.js",
    reference: "./const-DewCs8rR.js",
    target: "assets/const-DewCs8rR.js",
  },
  {
    importer: "assets/index.html-BIQJl0Rs.js",
    reference: "./index-D1RQGaBl.js",
    target: "assets/index-D1RQGaBl.js",
  },
  {
    importer: "assets/index.html-BIQJl0Rs.js",
    reference: "./index-C1oC9I1t.js",
    target: "assets/index-C1oC9I1t.js",
  },
  {
    importer: "assets/index.html-BIQJl0Rs.js",
    reference: "./const-DewCs8rR.js",
    target: "assets/const-DewCs8rR.js",
  },
  {
    importer: "assets/index.html-DwAgYr4P.js",
    reference: "src/assets/logo/favicon-128.png",
    target: "src/assets/logo/favicon-128.png",
  },
  {
    importer: "injects/index.js",
    reference: "ffmpeg/ffmpeg-core.js",
    target: "ffmpeg/ffmpeg-core.js",
  },
  {
    importer: "injects/index.js",
    reference: "ffmpeg/ffmpeg-core.wasm",
    target: "ffmpeg/ffmpeg-core.wasm",
  },
  {
    importer: "assets/index.ts-qnr4TIc5.js",
    reference: "injects/proxy.js",
    target: "injects/proxy.js",
  },
  {
    importer: "assets/index.ts-qnr4TIc5.js",
    reference: "injects/index.css",
    target: "injects/index.css",
  },
  {
    importer: "assets/index.ts-qnr4TIc5.js",
    reference: "injects/vendors.js",
    target: "injects/vendors.js",
  },
  {
    importer: "assets/index.ts-qnr4TIc5.js",
    reference: "injects/index.js",
    target: "injects/index.js",
  },
];

function assertSafeRelativePath(relativePath, label) {
  if (
    typeof relativePath !== "string" ||
    relativePath.length === 0 ||
    relativePath.includes("\\") ||
    path.posix.isAbsolute(relativePath) ||
    relativePath.split("/").some((part) => part === "" || part === "." || part === "..")
  ) {
    throw new Error(`${label} is not a safe extension-relative path: ${relativePath}`);
  }
}

function resolveInside(rootDirectory, relativePath, label) {
  assertSafeRelativePath(relativePath, label);
  const resolvedPath = path.resolve(rootDirectory, ...relativePath.split("/"));
  const relativeToRoot = path.relative(rootDirectory, resolvedPath);
  if (
    relativeToRoot === "" ||
    relativeToRoot.startsWith(`..${path.sep}`) ||
    relativeToRoot === ".." ||
    path.isAbsolute(relativeToRoot)
  ) {
    throw new Error(`${label} escapes its allowed root: ${relativePath}`);
  }
  return resolvedPath;
}

function assertMapIsValid() {
  const sources = new Set();
  const destinations = new Set();
  for (const { source, destination } of RUNTIME_FILE_MAP) {
    assertSafeRelativePath(source, "Runtime source");
    assertSafeRelativePath(destination, "Runtime destination");
    if (sources.has(source)) throw new Error(`Duplicate runtime source: ${source}`);
    if (destinations.has(destination))
      throw new Error(`Duplicate runtime destination: ${destination}`);
    sources.add(source);
    destinations.add(destination);
  }
}

function sha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

function listFiles(directory, relativeDirectory = "") {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const relativePath = relativeDirectory
      ? `${relativeDirectory}/${entry.name}`
      : entry.name;
    const entryPath = path.join(directory, entry.name);
    if (entry.isSymbolicLink())
      throw new Error(`Distribution contains a symbolic link: ${relativePath}`);
    if (entry.isDirectory()) {
      files.push(...listFiles(entryPath, relativePath));
    } else if (entry.isFile()) {
      files.push(relativePath);
    } else {
      throw new Error(`Distribution contains a non-file entry: ${relativePath}`);
    }
  }
  return files;
}

function assertOutputFile(outputFiles, relativePath, description) {
  if (!outputFiles.has(relativePath))
    throw new Error(`${description} references missing distribution file "${relativePath}"`);
}

function collectManifestReferences(manifest) {
  const references = [];
  const add = (filePath, description) => {
    if (filePath) references.push({ filePath, description });
  };

  add(manifest.action?.default_icon, "manifest action icon");
  add(manifest.action?.default_popup, "manifest popup");
  add(manifest.background?.service_worker, "manifest service worker");
  add(manifest.options_page, "manifest options page");
  add(manifest.options_ui?.page, "manifest options UI");
  add(manifest.devtools_page, "manifest DevTools page");
  add(manifest.side_panel?.default_path, "manifest side panel");
  for (const [size, filePath] of Object.entries(manifest.icons ?? {}))
    add(filePath, `manifest icon ${size}`);
  for (const [index, contentScript] of (manifest.content_scripts ?? []).entries()) {
    for (const filePath of contentScript.js ?? [])
      add(filePath, `manifest content script ${index} JavaScript`);
    for (const filePath of contentScript.css ?? [])
      add(filePath, `manifest content script ${index} CSS`);
  }
  for (const [index, override] of Object.entries(
    manifest.chrome_url_overrides ?? {},
  ))
    add(override, `manifest URL override ${index}`);
  for (const [index, resources] of (
    manifest.web_accessible_resources ?? []
  ).entries()) {
    for (const resource of resources.resources ?? []) {
      if (resource !== "*" && !resource.includes("*"))
        add(resource, `manifest web-accessible resource ${index}`);
    }
  }
  return references;
}

function resolveHtmlReference(htmlPath, reference) {
  if (
    !reference ||
    reference.startsWith("#") ||
    /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(reference)
  ) {
    return null;
  }
  const decodedReference = reference.split(/[?#]/, 1)[0];
  if (!decodedReference) return null;
  const packagePath = decodedReference.startsWith("/")
    ? decodedReference.slice(1)
    : path.posix.join(path.posix.dirname(htmlPath), decodedReference);
  return path.posix.normalize(packagePath);
}

function validateHtmlReferences(rootDirectory, outputFiles) {
  const htmlPaths = RUNTIME_FILE_MAP
    .map(({ source }) => source)
    .filter((filePath) => filePath.endsWith(".html"));
  for (const htmlPath of htmlPaths) {
    const source = readFileSync(
      resolveInside(rootDirectory, htmlPath, "HTML source"),
      "utf8",
    );
    const attributes = source.matchAll(/\b(?:src|href)\s*=\s*(["'])(.*?)\1/gi);
    for (const [, , reference] of attributes) {
      const packagePath = resolveHtmlReference(htmlPath, reference);
      if (packagePath)
        assertOutputFile(outputFiles, packagePath, `${htmlPath} reference`);
    }
  }
}

function validateManifest(rootDirectory, distDirectory, outputFiles) {
  const sourceManifestPath = resolveInside(
    rootDirectory,
    "manifest.json",
    "Source manifest",
  );
  const outputManifestPath = resolveInside(
    distDirectory,
    "manifest.json",
    "Distribution manifest",
  );
  const sourceManifest = JSON.parse(readFileSync(sourceManifestPath, "utf8"));
  const outputManifest = JSON.parse(readFileSync(outputManifestPath, "utf8"));
  if (JSON.stringify(sourceManifest) !== JSON.stringify(outputManifest))
    throw new Error("Generated manifest contents differ from the source manifest");

  for (const { filePath, description } of collectManifestReferences(outputManifest))
    assertOutputFile(outputFiles, filePath, description);

  for (const [index, resources] of (
    outputManifest.web_accessible_resources ?? []
  ).entries()) {
    for (const resource of resources.resources ?? []) {
      if (!resource.includes("*")) continue;
      const pattern = new RegExp(
        `^${resource
          .split("*")
          .map((part) => part.replace(/[|\\{}()[\]^$+?.]/g, "\\$&"))
          .join(".*")}$`,
      );
      if (![...outputFiles].some((filePath) => pattern.test(filePath)))
        throw new Error(
          `Manifest web-accessible resource pattern ${index} matches no output files: "${resource}"`,
        );
    }
  }
}

function validateKnownRuntimeDependencies(rootDirectory, outputFiles) {
  const mappedSources = new Set(RUNTIME_FILE_MAP.map(({ source }) => source));
  for (const { importer, reference, target } of KNOWN_RUNTIME_DEPENDENCIES) {
    if (!mappedSources.has(importer))
      throw new Error(`Runtime dependency importer is not mapped: ${importer}`);
    if (!mappedSources.has(target))
      throw new Error(`Runtime dependency target is not mapped: ${target}`);
    assertOutputFile(outputFiles, target, `Runtime dependency from ${importer}`);
    const importerSource = readFileSync(
      resolveInside(rootDirectory, importer, "Runtime dependency importer"),
      "utf8",
    );
    if (!importerSource.includes(reference))
      throw new Error(
        `Known runtime dependency "${reference}" is no longer referenced by ${importer}`,
      );
  }

  const backgroundSource = readFileSync(
    resolveInside(
      rootDirectory,
      "assets/index.ts-qnr4TIc5.js",
      "Background bundle",
    ),
    "utf8",
  );
  const injectionReferences = [
    'js: ["injects/proxy.js"]',
    'css: ["injects/index.css"]',
    'js: ["injects/vendors.js", "injects/index.js"]',
  ];
  let previousIndex = -1;
  for (const reference of injectionReferences) {
    const index = backgroundSource.indexOf(reference);
    if (index <= previousIndex)
      throw new Error(
        "MAIN-world script and stylesheet registration order has changed",
      );
    previousIndex = index;
  }
  if (
    !backgroundSource.includes('runAt: "document_start"') ||
    !backgroundSource.includes('runAt: "document_end"') ||
    (backgroundSource.match(/world: "MAIN"/g) ?? []).length < 2
  ) {
    throw new Error(
      "MAIN-world execution timing or world registration differs from the current runtime contract",
    );
  }
}

function cleanDistributionDirectory(rootDirectory) {
  const distDirectory = path.resolve(rootDirectory, DIST_DIRECTORY_NAME);
  if (
    path.dirname(distDirectory) !== rootDirectory ||
    path.basename(distDirectory) !== DIST_DIRECTORY_NAME
  ) {
    throw new Error("Refusing to clean a distribution directory outside the repository root");
  }
  if (existsSync(distDirectory)) {
    const distStats = lstatSync(distDirectory);
    if (!distStats.isDirectory() || distStats.isSymbolicLink())
      throw new Error("Refusing to clean dist/: it must be a real directory");
    rmSync(distDirectory, { recursive: true, force: true });
  }
  mkdirSync(distDirectory);
  return distDirectory;
}

export async function buildDistribution(rootDirectory = REPOSITORY_ROOT) {
  const resolvedRoot = path.resolve(rootDirectory);
  const distDirectory = path.resolve(resolvedRoot, DIST_DIRECTORY_NAME);
  assertMapIsValid();

  for (const { source } of RUNTIME_FILE_MAP) {
    const sourcePath = resolveInside(resolvedRoot, source, "Runtime source");
    let stats;
    try {
      stats = lstatSync(sourcePath);
    } catch (error) {
      throw new Error(`Required runtime source is unavailable: ${source} (${error.message})`);
    }
    if (!stats.isFile() || stats.isSymbolicLink())
      throw new Error(`Runtime source is not a regular file: ${source}`);
  }

  const cleanedDistDirectory = cleanDistributionDirectory(resolvedRoot);
  for (const { source, destination } of RUNTIME_FILE_MAP) {
    const sourcePath = resolveInside(resolvedRoot, source, "Runtime source");
    const destinationPath = resolveInside(
      cleanedDistDirectory,
      destination,
      "Runtime destination",
    );
    mkdirSync(path.dirname(destinationPath), { recursive: true });
    copyFileSync(sourcePath, destinationPath);
  }

  const outputFilesArray = listFiles(cleanedDistDirectory).sort();
  const expectedFiles = RUNTIME_FILE_MAP
    .map(({ destination }) => destination)
    .sort();
  if (JSON.stringify(outputFilesArray) !== JSON.stringify(expectedFiles)) {
    const expected = new Set(expectedFiles);
    const actual = new Set(outputFilesArray);
    const missing = expectedFiles.filter((filePath) => !actual.has(filePath));
    const unexpected = outputFilesArray.filter((filePath) => !expected.has(filePath));
    throw new Error(
      `Distribution file set mismatch (missing: ${missing.join(", ") || "none"}; unexpected: ${unexpected.join(", ") || "none"})`,
    );
  }

  const outputFiles = new Set(outputFilesArray);
  validateManifest(resolvedRoot, cleanedDistDirectory, outputFiles);
  validateHtmlReferences(resolvedRoot, outputFiles);
  validateKnownRuntimeDependencies(resolvedRoot, outputFiles);

  for (const { source, destination } of RUNTIME_FILE_MAP) {
    const sourcePath = resolveInside(resolvedRoot, source, "Runtime source");
    const destinationPath = resolveInside(
      cleanedDistDirectory,
      destination,
      "Runtime destination",
    );
    const [sourceHash, destinationHash] = await Promise.all([
      sha256(sourcePath),
      sha256(destinationPath),
    ]);
    if (sourceHash !== destinationHash)
      throw new Error(
        `SHA-256 mismatch for ${source} -> ${destination}: ${sourceHash} != ${destinationHash}`,
      );
  }

  return {
    directory: distDirectory,
    fileCount: outputFilesArray.length,
    files: outputFilesArray,
  };
}

async function main() {
  const result = await buildDistribution();
  console.log(
    `Built ${result.fileCount} runtime files in dist/; manifest and runtime references validated; SHA-256 parity verified.`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`Distribution build failed: ${error.stack ?? error.message}`);
    process.exitCode = 1;
  });
}
