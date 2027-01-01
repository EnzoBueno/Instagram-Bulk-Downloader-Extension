import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const backgroundSource = readFileSync(
  fileURLToPath(
    new URL("../assets/index.ts-qnr4TIc5.js", import.meta.url),
  ),
  "utf8",
);

function between(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from);
  return source.slice(from, to);
}

test("background phase 4E uses descriptive messaging and storage bindings", () => {
  assert.match(backgroundSource, /class DownloadMessagingClient/);
  assert.match(backgroundSource, /function createStorageBucketAccess/);
  assert.match(backgroundSource, /function createStorageLockName/);
  assert.match(backgroundSource, /function readStorageBucket/);
  assert.match(backgroundSource, /createStorageLockName\(key\).*exclusive/s);
});

test("download messaging acknowledgements distinguish success and errors", async () => {
  let externalListener;
  let internalListener;
  const tabsRemoved = [];
  const context = vm.createContext({
    Promise,
    console: { log() {}, error() {} },
    chrome: {
      runtime: {
        onMessageExternal: {
          addListener(listener) {
            externalListener = listener;
          },
        },
        onMessage: {
          addListener(listener) {
            internalListener = listener;
          },
        },
      },
      tabs: {
        onRemoved: {
          addListener(listener) {
            tabsRemoved.push(listener);
          },
        },
        async get() {
          return { id: 7 };
        },
        async sendMessage() {},
      },
    },
  });

  vm.runInContext(
    `${between(
      backgroundSource,
      "class DownloadMessagingClient {",
      "function createDownloadCallbackId()",
    )}
     this.DownloadMessagingClient = DownloadMessagingClient;`,
    context,
  );

  const client = new context.DownloadMessagingClient("synthetic", false);
  client.on("successAction", async (value) => `ok:${value}`);
  client.on("failureAction", async () => {
    throw new Error("synthetic failure");
  });

  let acknowledgement;
  const result = await new Promise((resolve) => {
    internalListener(
      {
        from: "__contentScript__",
        slug: "synthetic",
        action: "successAction",
        payload: ["value"],
      },
      { tab: { id: 7 } },
      (value) => resolve(value),
    );
  });
  acknowledgement = result;
  assert.deepEqual(
    JSON.parse(JSON.stringify(acknowledgement)),
    { status: "success", result: "ok:value" },
  );

  const failure = await new Promise((resolve) => {
    internalListener(
      {
        from: "__contentScript__",
        slug: "synthetic",
        action: "failureAction",
        payload: [],
      },
      { tab: { id: 7 } },
      (value) => resolve(value),
    );
  });
  assert.equal(failure.status, "error");
  assert.match(failure.errorMessage, /synthetic failure/);
  assert.equal(tabsRemoved.length, 1);
  assert.equal(typeof externalListener, "function");
});
