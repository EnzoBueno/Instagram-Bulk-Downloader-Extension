import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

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

function createErrorHelpers() {
  const context = vm.createContext({ Date, Error });
  vm.runInContext(
    `${between(
      extensionSource,
      "function parseAjaxError(errorValue) {",
      'const Ee = "__fb_error_records"',
    )}
     this.errorHelpers = {
       getErrorMessage,
       getHttpStatus,
       getRetryAfterMs,
       getUserFacingErrorMessage,
       isAuthenticationRestriction,
       isGraphQLSchemaError,
       isHttp429Error,
       isInstagramRateLimitError,
       createPausedDownload,
     };`,
    context,
  );
  return context.errorHelpers;
}

function createGraphQLRetryHarness(requestImplementation) {
  const calls = [];
  const delays = [];
  const errors = [];
  const context = vm.createContext({
    Error,
    GRAPHQL_RETRY_OPTIONS: { maxRetries: 3, retryDelay: 1000 },
    waitForRetryDelay: async (delayMs) => delays.push(delayMs),
    gt: async (...args) => {
      calls.push(args);
      return requestImplementation(...args);
    },
    errorText: (error) => error?.message ?? String(error),
    isGraphQLSchemaError: (error) => error?.graphqlSchema === true,
    isInstagramRateLimitError: (error) => error?.status === 429,
    isAuthenticationRestriction: (error) =>
      error?.status === 401 || error?.status === 403,
    console: {
      warn() {},
      error: (...args) => errors.push(args),
    },
  });
  vm.runInContext(
    `${between(
      extensionSource,
      "async function requestGraphQLWithRetries(",
      'const routerDispatcherModuleName = "useCometRouterDispatcher"',
    )}
     this.requestGraphQLWithRetries = requestGraphQLWithRetries;`,
    context,
  );
  return {
    calls,
    delays,
    errors,
    request: (retryOptions) =>
      context.requestGraphQLWithRetries(
        { graphqlName: "SyntheticQuery" },
        {},
        true,
        retryOptions,
      ),
  };
}

test("classifies structured HTTP, authentication, and GraphQL errors distinctly", () => {
  const errors = createErrorHelpers();

  assert.equal(errors.getHttpStatus('{"response":{"status":"429"}}'), 429);
  assert.equal(errors.isHttp429Error({ statusCode: 429 }), true);
  assert.equal(
    errors.isAuthenticationRestriction({ message: "checkpoint_required" }),
    true,
  );
  assert.equal(
    errors.isAuthenticationRestriction({ response: { status: 403 } }),
    true,
  );
  assert.equal(
    errors.isGraphQLSchemaError({ message: "Cannot query field `media`" }),
    true,
  );
  assert.equal(
    errors.isGraphQLSchemaError({
      message: "GraphQL validation error",
      status: 429,
    }),
    false,
  );
  assert.equal(
    errors.isGraphQLSchemaError({
      message: "GraphQL validation error",
      status: 401,
    }),
    false,
  );
  assert.equal(
    errors.isInstagramRateLimitError({ message: "rate_limit_exceeded" }),
    true,
  );
});

test("Retry-After metadata becomes a pause deadline and keeps its continuation", () => {
  const errors = createErrorHelpers();
  const startedAt = Date.now();
  const continuation = {
    kind: "media",
    items: [{ id: "pending" }],
  };
  const paused = errors.createPausedDownload(
    { response: { headers: { "retry-after": "1.5" } } },
    continuation,
  );

  assert.equal(paused.retryAfterMs, 1500);
  assert.ok(paused.resumeAt >= startedAt + 1500);
  assert.equal(paused.kind, "media");
  assert.equal(paused.items[0].id, "pending");
  assert.equal(errors.getRetryAfterMs({ retryAfter: "invalid" }), null);
});

test("user-facing messages distinguish throttling, authentication, and schema errors", () => {
  const errors = createErrorHelpers();

  assert.match(
    errors.getUserFacingErrorMessage("HTTP 429"),
    /temporarily returned HTTP 429/,
  );
  assert.match(
    errors.getUserFacingErrorMessage("checkpoint_required"),
    /requires authentication or a security check/,
  );
  assert.match(
    errors.getUserFacingErrorMessage("Cannot query field"),
    /not a rate limit/,
  );
  assert.doesNotMatch(errors.getUserFacingErrorMessage("1675012 missing_required_variable_value"), /reload/i);
  assert.equal(
    errors.getErrorMessage({ errors: [{ message: "synthetic detail" }] }),
    "synthetic detail",
  );
});

test("GraphQL retries use exponential delays and include the initial attempt", async () => {
  let requestAttempts = 0;
  const harness = createGraphQLRetryHarness(async () => {
    requestAttempts += 1;
    if (requestAttempts < 3) throw new Error("temporary network failure");
    return { data: "ok" };
  });

  const response = await harness.request({ maxRetries: 3, retryDelay: 1000 });

  assert.deepEqual(JSON.parse(JSON.stringify(response)), { data: "ok" });
  assert.equal(requestAttempts, 3);
  assert.deepEqual(harness.delays, [1000, 2000]);
});

test("GraphQL terminal failures stop after the configured retry count", async () => {
  const harness = createGraphQLRetryHarness(async () => {
    throw new Error("persistent network failure");
  });

  await assert.rejects(
    harness.request({ maxRetries: 2, retryDelay: 250 }),
    /persistent network failure/,
  );

  assert.equal(harness.calls.length, 3);
  assert.deepEqual(harness.delays, [250, 500]);
  assert.match(harness.errors[0][0], /failed after 2 retries/);
});

test("GraphQL schema, rate-limit, and authentication failures bypass retries", async () => {
  const terminalErrors = [
    { message: "schema mismatch", graphqlSchema: true },
    { message: "rate limited", status: 429 },
    { message: "authentication required", status: 401 },
  ];

  for (const terminalError of terminalErrors) {
    const harness = createGraphQLRetryHarness(async () => {
      throw terminalError;
    });

    await assert.rejects(harness.request({ maxRetries: 3, retryDelay: 50 }));

    assert.equal(harness.calls.length, 1);
    assert.deepEqual(harness.delays, []);
  }
});
