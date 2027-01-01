import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const readSource = (relativePath) =>
  readFileSync(
    fileURLToPath(new URL(relativePath, import.meta.url)),
    "utf8",
  );

const backgroundSource = readSource("../assets/index.ts-qnr4TIc5.js");
const injectedSource = readSource("../injects/index.js");
const popupSource = readSource("../assets/index.html-DwAgYr4P.js");

function between(source, start, end) {
  const startIndex = source.indexOf(start);
  assert.notEqual(startIndex, -1, `Missing source marker: ${start}`);
  const endIndex = source.indexOf(end, startIndex + start.length);
  assert.notEqual(endIndex, -1, `Missing source marker: ${end}`);
  return source.slice(startIndex, endIndex);
}

test("remote error reporting is removed while local diagnostics remain", () => {
  assert.doesNotMatch(
    backgroundSource,
    /esuit-dev-sentry|new AccountMessagingClient\(/i,
  );
  assert.doesNotMatch(injectedSource, /send\(["']sentry["']\)|reportErrorToSentry/i);
  assert.match(injectedSource, /function reportGraphQLDiagnosticLocally/);
  assert.match(injectedSource, /function showApiRequestErrorModal/);
  assert.match(injectedSource, /Download errors message/);
  assert.match(injectedSource, /GraphQL request failed after/);
});

test("GraphQL configuration diagnostics do not log URLs or account data", () => {
  const entries = [];
  const context = vm.createContext({
    console: {
      error: (...args) => entries.push(["error", ...args]),
      warn: (...args) => entries.push(["warn", ...args]),
    },
  });
  vm.runInContext(
    `${between(
      injectedSource,
      "function reportGraphQLDiagnosticLocally(",
      "const waitForRetryDelay",
    )}
     this.reportGraphQLDiagnosticLocally = reportGraphQLDiagnosticLocally;`,
    context,
  );

  context.reportGraphQLDiagnosticLocally(
    "warn",
    "document-id-changed",
    "SyntheticProfileQuery",
  );
  context.reportGraphQLDiagnosticLocally(
    "error",
    "remote-config-unavailable",
    "https://www.instagram.com/private_user/?sessionid=synthetic-secret",
  );

  const diagnostics = JSON.stringify(entries);
  assert.equal(entries.length, 2);
  assert.equal(entries[0][0], "warn");
  assert.equal(entries[1][0], "error");
  assert.match(diagnostics, /SyntheticProfileQuery/);
  assert.match(diagnostics, /unknown/);
  assert.doesNotMatch(
    diagnostics,
    /instagram\.com|private_user|sessionid|synthetic-secret/i,
  );
});

test("promotional recommendation requests and widgets are absent", () => {
  for (const source of [injectedSource, popupSource]) {
    assert.doesNotMatch(source, /stats\.esuit\.dev/i);
    assert.doesNotMatch(source, /esuit\.dev\/extensions\//i);
    assert.doesNotMatch(source, /Useful extensions for you/);
    assert.doesNotMatch(source, /extsProjectIdArr/);
  }

  assert.doesNotMatch(injectedSource, /function ir\(/);
  assert.doesNotMatch(popupSource, /function he\(/);
});

test("required GraphQL and subscription services remain configured", () => {
  assert.match(injectedSource, /graphql-info\.esuit\.dev/);
  assert.match(injectedSource, /esuit-dev-site-graphql-args\.web\.app/);
  assert.match(backgroundSource, /getusersubscription-[^"]+\.a\.run\.app/);
  assert.match(backgroundSource, /static-data\.esuit\.dev\/index\.json/);
});

test("download completion summary remains without recommendations", () => {
  const summarySource = between(
    injectedSource,
    "function DownloadSuccessSummary() {",
    "function DownloadEmptyState() {",
  );
  const context = vm.createContext({
    DownloadLifecycleContext: {},
    g: "feedback-url",
    K: () => ({ type: "actions" }),
    lr: () => ({ type: "review" }),
    n: { Alert: "Alert", Space: "Space" },
    r: {
      Fragment: "Fragment",
      jsx: (type, props) => ({ type, props }),
      jsxs: (type, props) => ({ type, props }),
    },
    t: { useContext: () => ({ downloadCountRef: { current: 3 } }) },
  });
  vm.runInContext(
    `${summarySource}
     this.renderDownloadSuccessSummary = DownloadSuccessSummary;`,
    context,
  );

  const summary = context.renderDownloadSuccessSummary();
  const children = summary.props.children.props.message.props.children;
  assert.equal(children[0].props.children, "🎉🎉🎉 Download Successful");
  assert.deepEqual(JSON.parse(JSON.stringify(children[1].props.children)), [
    3,
    " photos",
  ]);
  assert.equal(children[2].type, context.lr);
  assert.equal(children[3].type, context.K);
});
