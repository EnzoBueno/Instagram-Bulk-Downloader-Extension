import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const backgroundSource = readFileSync(
  fileURLToPath(new URL("../assets/index.ts-qnr4TIc5.js", import.meta.url)),
  "utf8",
);
const extensionSource = readFileSync(
  fileURLToPath(new URL("../injects/index.js", import.meta.url)),
  "utf8",
);

function between(source, start, end) {
  const startIndex = source.indexOf(start);
  assert.notEqual(startIndex, -1, `Missing source marker: ${start}`);
  const endIndex = source.indexOf(end, startIndex + start.length);
  assert.notEqual(endIndex, -1, `Missing source marker: ${end}`);
  return source.slice(startIndex, endIndex);
}

function createResumeProviderHarness() {
  const messages = [];
  const contexts = new Map();
  const dialogContext = {};
  const lifecycleContext = {};
  const restoredCursor = {
    collectionToken: "profile-1_posts",
    lastCursor: "stored-cursor",
    lastIndex: 12,
    lastUpdateAt: 1_700_000_000,
  };
  const resumeDownloadPayload = {
    current: { lastCursor: "old-cursor", lastIndex: 12 },
  };
  contexts.set(dialogContext, {
    collectionId: "profile-1_posts",
    open: true,
  });
  contexts.set(lifecycleContext, {
    downloadCountRef: { current: 4 },
    resumeDownloadPayload,
  });
  let currentResumeCursor = null;
  const messageClient = {
    send(action, payload) {
      messages.push([action, payload]);
      return action === "getResumeCursor"
        ? Promise.resolve(restoredCursor)
        : Promise.resolve();
    },
  };
  const context = vm.createContext({
    Promise,
    console: { error() {} },
    t: {
      createContext: () => ({ Provider: "ResumeCursorProvider" }),
      useContext: (contextRef) => contexts.get(contextRef),
      useState(initialValue) {
        if (null === currentResumeCursor)
          currentResumeCursor = initialValue;
        return [
          currentResumeCursor,
          (value) => {
            currentResumeCursor = value;
          },
        ];
      },
      useEffect(effect) {
        effect();
      },
    },
    r: { jsx: (type, props) => ({ type, props }) },
    pe: () => messageClient,
    DownloadDialogContext: dialogContext,
    DownloadLifecycleContext: lifecycleContext,
  });
  vm.runInContext(
    `${between(
      extensionSource,
      "const ResumeCursorContext = t.createContext(null);",
      "function createAccountRequestThrottle() {",
    )}
     this.createResumeProvider = ResumeCursorProvider;`,
    context,
  );
  return {
    context,
    messages,
    resumeDownloadPayload,
  };
}

function createStorageHarness() {
  const storage = {};
  let registeredClient;
  const context = vm.createContext({
    Date,
    Promise,
    q: "synthetic-project",
    chrome: {
      storage: {
        local: {
          get(bucket, callback) {
            callback(
              bucket in storage
                ? { [bucket]: JSON.parse(JSON.stringify(storage[bucket])) }
                : {},
            );
          },
          async set(values) {
            Object.assign(storage, JSON.parse(JSON.stringify(values)));
          },
          async remove(buckets) {
            for (const bucket of buckets) delete storage[bucket];
          },
        },
      },
    },
    navigator: {
      locks: {
        request: async (_name, _options, callback) => callback(),
      },
    },
    se: (value, schema) =>
      value === undefined
        ? JSON.parse(JSON.stringify(schema.default))
        : value,
    Nt: () => true,
    registerDownloadFileByUriHandler() {},
    w() {},
    DownloadMessagingClient: function MockMessagingClient() {
      this.handlers = new Map();
      this.on = (action, handler) => this.handlers.set(action, handler);
      registeredClient = this;
    },
  });
  vm.runInContext(
    [
      between(
        backgroundSource,
        "function createStorageBucketAccess(a, e) {",
        "function createStorageLockName(a) {",
      ),
      between(
        backgroundSource,
        "function createStorageLockName(a) {",
        "function readStorageBucket(a) {",
      ),
      between(
        backgroundSource,
        "function readStorageBucket(a) {",
        "function Le() {",
      ),
      between(
        backgroundSource,
        "function Pt() {",
        "function registerDownloadFileByUriHandler(",
      ),
      between(
        backgroundSource,
        "const downloadedFilesIdBucketSchema = {",
        "function registerDownloadStorageHandlers() {",
      ),
      between(
        backgroundSource,
        "function registerDownloadStorageHandlers() {",
        "function Nt() {",
      ),
      "this.registerDownloadStorageHandlers = registerDownloadStorageHandlers;",
    ].join("\n"),
    context,
  );
  context.registerDownloadStorageHandlers();
  return { handlers: registeredClient.handlers, storage };
}

test("resume cursor storage replaces by collection token, retrieves, and removes only that entry", async () => {
  const { handlers, storage } = createStorageHarness();

  await handlers.get("setResumeCursor")({
    collectionToken: "profile-1_posts",
    lastCursor: "cursor-one",
    lastIndex: 7,
  });
  await handlers.get("setResumeCursor")({
    collectionToken: "profile-2_reels",
    lastCursor: "cursor-other",
    lastIndex: 4,
  });
  await handlers.get("setResumeCursor")({
    collectionToken: "profile-1_posts",
    lastCursor: "cursor-two",
    lastIndex: 9,
  });

  const storedCursors = storage.resumeCursor;
  assert.equal(storedCursors.length, 2);
  assert.equal(storedCursors[0].lastCursor, "cursor-two");
  assert.equal(storedCursors[0].lastIndex, 9);
  assert.ok(Number.isInteger(storedCursors[0].lastUpdateAt));
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        await handlers.get("getResumeCursor")("profile-1_posts"),
      ),
    ),
    storedCursors[0],
  );
  assert.equal(await handlers.get("getResumeCursor")("missing"), null);

  await handlers.get("removeResumeCursor")("profile-1_posts");

  assert.deepEqual(
    storage.resumeCursor.map((record) => record.collectionToken),
    ["profile-2_reels"],
  );
});

test("resume cursor handler ignores records without a collection token", async () => {
  const { handlers, storage } = createStorageHarness();

  await handlers.get("setResumeCursor")({
    lastCursor: "orphaned-cursor",
    lastIndex: 3,
  });

  assert.equal(storage.resumeCursor, undefined);
});

test("page resume provider restores by collection token and sends unchanged cursor/index messages", async () => {
  const harness = createResumeProviderHarness();
  harness.context.createResumeProvider({ children: "synthetic-child" });
  await Promise.resolve();
  await Promise.resolve();
  const providerElement = harness.context.createResumeProvider({
    children: "synthetic-child",
  });
  const providerValue = providerElement.props.value;

  assert.deepEqual(
    JSON.parse(JSON.stringify(providerValue.resumeCursor)),
    {
      collectionToken: "profile-1_posts",
      lastCursor: "stored-cursor",
      lastIndex: 12,
      lastUpdateAt: 1_700_000_000,
    },
  );
  assert.equal(providerValue.updateResumeCursor("old-cursor"), undefined);
  providerValue.updateResumeCursor("next-cursor");
  await providerValue.removeResumeCursor();

  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        harness.messages.filter(
          ([action]) => action !== "getResumeCursor",
        ),
      ),
    ),
    [
      [
        "setResumeCursor",
        {
          collectionToken: "profile-1_posts",
          lastCursor: "next-cursor",
          lastIndex: 16,
        },
      ],
      ["removeResumeCursor", "profile-1_posts"],
    ],
  );
});
