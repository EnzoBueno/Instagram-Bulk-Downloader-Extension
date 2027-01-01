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

function createAccountHarness(initialCustomer = {}) {
  const handlers = new Map();
  const forwarded = [];
  let customer = JSON.parse(JSON.stringify(initialCustomer));
  let fetchCount = 0;

  const context = vm.createContext({
    Promise,
    console: { error() {} },
    URLSearchParams,
    setTimeout,
    fetch: async () => {
      fetchCount++;
      return {
        json: async () => ({
          stripeId: "synthetic-stripe",
          email: "synthetic@example.invalid",
          name: "Synthetic",
          allPayments: [{ status: "active", priceId: "price-basic" }],
        }),
      };
    },
    chrome: {
      runtime: { id: "synthetic-extension" },
      extension: { getViews: () => [] },
      tabs: {
        async create() {},
        async query() {
          return [];
        },
        async remove() {},
      },
    },
    M(action, handler) {
      handlers.set(action, handler);
    },
    me(action, handler) {
      handlers.set(action, handler);
    },
    Ee: async (key) => {
      if (key === "customerDataV2") customer = {};
      if (key === "features") {}
    },
    X: async () => JSON.parse(JSON.stringify(customer)),
    Me: async (_key, updater) => {
      customer = await updater(customer);
    },
    w(action) {
      forwarded.push(action);
      return Promise.resolve(true);
    },
    we: () => false,
    Le: () => 1_700_000_000,
    Fe: { RETURN_EXT_LOCAL: "return_ext_local" },
    Ye: () => "synthetic-token",
    T: { FREE: "free", BASIC: "basic", PREMIUM: "premium" },
    Ve: () => true,
    He: () => false,
    We: () => false,
    Je: () => false,
    Ke: () => false,
    Ge: () => false,
    Xe: [],
    Qe: [],
    pe: [],
    be: [],
    ye: [],
    De: [],
    fetchStaticFeatureCatalog: async () => [
      {
        projectId: "synthetic-project",
        prices: [{ id: "price-basic", plan: "basic" }],
      },
    ],
    hasActivePaymentForPlan: () => true,
    ze: () => false,
  });

  vm.runInContext(
    `${between(
      backgroundSource,
      "function registerAccountHandlers(a) {",
      "async function fetchStaticFeatureCatalog()",
    )}
     this.registerAccountHandlers = registerAccountHandlers;`,
    context,
  );
  context.registerAccountHandlers({ projectId: "synthetic-project", hostMatch: [] });
  return {
    handlers,
    forwarded,
    get fetchCount() {
      return fetchCount;
    },
  };
}

test("empty account state does not revalidate or issue account requests", async () => {
  const harness = createAccountHarness({});
  assert.equal(await harness.handlers.get("getCustomerData")(), undefined);
  assert.equal(await harness.handlers.get("reFetchCustomerData")(), false);
  assert.equal(harness.fetchCount, 0);
});

test("recent and forced account refreshes preserve customer-data boundaries", async () => {
  const recent = createAccountHarness({
    uid: "recent-user",
    plan: "basic",
    lastCheckAt: 1_700_000_000,
  });
  const recentCustomer = await recent.handlers.get("getCustomerData")();
  assert.equal(recentCustomer.uid, "recent-user");
  assert.equal(recent.fetchCount, 0);

  const forced = createAccountHarness({
    uid: "forced-user",
    plan: "free",
    lastCheckAt: 1_600_000_000,
  });
  assert.equal(await forced.handlers.get("reFetchCustomerData")(true), true);
  assert.equal(forced.fetchCount, 1);
  assert.deepEqual(forced.forwarded, ["rejectFeaturesToWindow"]);
});

test("memo settings retain storage-only persistence and feature bridge compatibility", () => {
  const memoSource = between(
    backgroundSource,
    "function registerUIMemoSettingsHandlers(settingsOptions) {",
    "let je = !1;",
  );
  assert.match(memoSource, /getFeaturesDataByPlan/);
  assert.match(memoSource, /chrome\.storage\.local\.get/);
  assert.match(memoSource, /chrome\.storage\.local\.set/);
});

test("feature settings merge preserves definitions and free-trial counters", () => {
  const mergeSource = between(
    backgroundSource,
    "function mergeFeatureSettingsWithDefinitions(a, e) {",
    "function registerUIMemoSettingsHandlers",
  );
  const context = vm.createContext({});
  vm.runInContext(
    `${mergeSource}
     this.mergeFeatureSettingsWithDefinitions = mergeFeatureSettingsWithDefinitions;`,
    context,
  );
  const merged = context.mergeFeatureSettingsWithDefinitions(
    [{ key: "filenameRule", defaultEnable: true }],
    {},
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(merged)),
    {
      filenameRule: {
        enable: true,
        currentFreeTryCount: 0,
      },
    },
  );
});
