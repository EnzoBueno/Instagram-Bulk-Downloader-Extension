import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../injects/index.js", import.meta.url), "utf8");
function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from);
  return source.slice(from, to);
}

const image = { pk: "1", media_type: 1, image_versions2: { candidates: [{ url: "photo.jpg" }] } };
const video = { id: "2", media_type: 2, image_versions2: { candidates: [{ url: "poster.jpg" }] },
  video_versions: [{ url: "clip.mp4" }] };
const reel = { id: "highlight:123", title: "Synthetic", user: { username: "example" }, items: [image, video] };
const flush = () => new Promise(resolve => setImmediate(resolve));

function viewerResponse(nodes) {
  const payload = { data: { xdt_api__v1__feed__reels_media__connection: {
    edges: nodes.map(node => ({ node: { ...node, reel_type: "highlight_reel" } })),
  } } };
  return { ok: true, text: async () => '<script type="application/json">' + JSON.stringify(payload) + '</script>' };
}

function dialog(fetchDocument, scripts = []) {
  const saves = [], state = [], settings = { filenameFormats: ["synthetic"], isSplitFolder: true };
  let index, cleanup, timer, updates = 0, pickerCalls = 0;
  const jsx = (type, props) => ({ type, ...props });
  const context = vm.createContext({
    document: { querySelectorAll: () => scripts },
    URLSearchParams, getHttpStatus: error => error?.status, fetch: fetchDocument,
    window: {
      location: { pathname: "/stories/highlights/123/", href: "https://example.test/stories/highlights/123/" },
      itemMediaTypes: { IMAGE: 1, VIDEO: 2, CAROUSEL_V2: 8 },
    },
    e: { get: (obj, path, fallback) => path.split(".").reduce((x,k) => x?.[k], obj) ?? fallback },
    po: () => ({}), sanitizeFolderName: name => name,
    r: { jsx, jsxs: jsx }, n: new Proxy({}, { get: (_, key) => key }), Ur: "Dialog",
    a: { CheckOutlined: "Check" }, L: { messageApi: { success() {} } },
    DownloadSettingsContext: settings,
    DownloadDialogContext: { fetchQueryRef: { current: async () => ({ items: await context.loadHighlightItems("123") }) } },
    isAuthenticationRestriction: () => false, isInstagramRateLimitError: () => false,
    useDirectoryPicker: () => ({ requestDirPicker: async () => ++pickerCalls }),
    generateAndSaveMedia: async options => saves.push(options), resetDuplicateFilenameCounts() {},
    setTimeout: callback => { timer = callback; }, clearTimeout() {},
    t: {
      useContext: value => value, useMemo: fn => fn(),
      useRef(value) { return state[index++] ??= { current: value }; },
      useState(value) {
        const i = index++;
        return [state[i] ??= value, next => {
          updates++;
          state[i] = typeof next === "function" ? next(state[i]) : next;
        }];
      },
      useEffect(effect) { cleanup ??= effect(); },
    },
  });
  vm.runInContext([
    section("function isUsableMediaRecord(", "function BulkHighlightsButton("),
    section('const reelApiModuleName = "PolarisInstapi"', "function HighlightDownloadControls("),
    section("function SelectMediaDownloadDialog(", "function DownloadDialog()"),
    section("function resolveMediaFolderSegments(", "function consumeMergingVideoFreeTry("),
  ].join("\n"), context);
  function render() { index = 0; return context.SelectMediaDownloadDialog(); }
  render();
  return { render, saves, settings, context, close: () => cleanup(), timeout: () => timer(),
    updates: () => updates, picks: () => pickerCalls };
}

test("Highlight previews, selection and folder picker use only the selected media", async () => {
  const app = dialog(async (path, options) => {
    assert.equal(path, "/stories/highlights/123/");
    assert.equal(options.redirect, "manual");
    return viewerResponse([{ ...reel, id: "other", items: [image] }, reel]);
  });
  await flush();
  const grid = () => app.render().children.children;
  const toggleAll = checked => grid()[0].children.onChange({ target: { checked } });
  const card = i => grid()[1][i].children.children;
  assert.match(card(0)[1].style.backgroundImage, /photo.jpg/);
  assert.match(card(1)[1].style.backgroundImage, /poster.jpg/);
  toggleAll(false);
  assert.equal(app.render().footer.disabled, true);
  toggleAll(true);
  assert.equal(grid()[0].children.checked, true);
  const toggle = (i, checked) => card(i)[2].children.onChange({ target: { checked } });
  toggle(0, false);
  toggle(1, false);
  toggle(1, true);
  assert.equal(grid()[0].children.indeterminate, true);
  await app.render().footer.onClick();
  assert.equal(app.picks(), 1);
  assert.deepEqual(app.saves.map(save => save.photo.uri), ["clip.mp4"]);
  const saved = app.saves[0];
  assert.equal(saved.filenameFormats, app.settings.filenameFormats);
  assert.equal(saved.isSplitFolder, true);
  assert.deepEqual(Array.from(app.context.resolveMediaFolderSegments(saved.photo, true, true)),
    ["example", "highlights", "Synthetic"]);
});

test("empty Highlight finishes with download disabled", async () => {
  const app = dialog(async () => viewerResponse([{ ...reel, items: [] }]));
  await flush();
  assert.equal(app.render().children.role, "status");
  assert.equal(app.render().footer.disabled, true);
});

test("selection reads the matching Highlight from nested Relay preload data and saves in viewer order", async () => {
  let calls = 0;
  const field = "xdt_api__v1__feed__reels_media__connection";
  const native = { data: { [field]: { page_info: { has_next_page: false }, edges: [
    { node: { ...reel, id: "highlight:999", reel_type: "highlight_reel", items: [] } },
    { node: { ...reel, reel_type: "highlight_reel" } },
  ] } } };
  const scripts = [{ textContent: JSON.stringify({ expectedPreloaders: [{ queryName: "PolarisStoriesV3HighlightsPageQuery" }] }) },
    { textContent: JSON.stringify({ require: [["RelayPrefetchedStreamCache", "next", [], [JSON.stringify(native)]]] }) }];
  const app = dialog(async () => { calls++; throw Error("unexpected request"); }, scripts);
  await flush();
  assert.equal(app.render().footer.disabled, false);
  await app.render().footer.onClick();
  assert.deepEqual(app.saves.map(save => [save.photo.id, save.photo.highlight.name]), [["1", "Synthetic"], ["2", "Synthetic"]]);
  assert.equal(calls, 0);
});

test("a replaced query releases the selection spinner without displaying stale items", async () => {
  let resolve;
  const app = dialog(() => new Promise(done => { resolve = done; }));
  app.context.DownloadDialogContext.fetchQueryRef.current = null;
  resolve({ data: { reels_media: [reel] } });
  await flush();
  assert.equal(app.render().footer.disabled, true);
  assert.match(app.render().children.message, /Selection changed/);
});

test("selection reports when the viewer serves a different Highlight", async () => {
  const app = dialog(async () => viewerResponse([{ ...reel, id: "highlight:999" }]));
  await flush();
  assert.equal(app.render().footer.disabled, true);
  assert.equal(app.render().children.message, "No matching Highlight media in viewer document");
});

test("rejected, malformed and stalled Highlight queries leave the spinner", async () => {
  const rejected = dialog(async () => ({ ok: false, status: 400 }));
  await flush();
  assert.equal(rejected.render().children.message, "Highlight request failed (HTTP 400)");
  for (const query of [async () => { throw Error("offline"); }, async () => ({ data: {} })]) {
    const app = dialog(query);
    await flush();
    assert.equal(app.render().children.type, "error");
    assert.equal(app.render().footer.disabled, true);
  }
  const app = dialog(() => new Promise(() => {}));
  app.timeout();
  assert.match(app.render().children.message, /timed out/);
});

test("late responses cannot update closed or timed-out dialogs", async () => {
  for (const finish of ["close", "timeout"]) {
    let resolve;
    const app = dialog(() => new Promise(done => { resolve = done; }));
    app[finish]();
    const before = app.updates();
    resolve({ data: { reels_media: [reel] } });
    await flush();
    assert.equal(app.updates(), before);
  }
});
