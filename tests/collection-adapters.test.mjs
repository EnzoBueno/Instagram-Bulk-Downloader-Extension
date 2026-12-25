import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../injects/index.js", import.meta.url), "utf8");
function section(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, start);
  return source.slice(from, to);
}

const load = Function("window", "e", "t", "r", "n", "useInstagramGraphQLAdapter", "fetchInstagramMediaDetails", "console", `
  const h = "test", DownloadDialogView = { DOWNLOAD_ALBUM: "album" };
  const DownloadDialogController = "dialog", sanitizeFolderName = value => value.replaceAll("/", "");
  const normalizeInstagramMediaList = items => items;
  const selectThumbnailUrl = candidates => candidates[0].url;
  ${section("function BulkHighlightsButton(", "function Ro(")}
  ${section('const reelApiModuleName = "PolarisInstapi"', "function HighlightDownloadControls(")}
  return { route: createInstagramCollectionQueryAdapter(), bulk: BulkHighlightsButton, loadHighlightItems };
`);

const helpers = {
  get(object, path, fallback) {
    const keys = path.replace(/\["([^"]+)"\]|\[(\d+)\]/g, ".$1$2").split(".").filter(Boolean);
    const value = keys.reduce((current, key) => current?.[key], object);
    return value === undefined ? fallback : value;
  },
  uniqBy(items, key) {
    return items.filter((item, index) => items.findIndex(other => other[key] === item[key]) === index);
  },
};

function harness(name, params, { apiGet, graphqlRequest, details } = {}) {
  const route = { rootView: { props: { id: "42", page_logging: { name } } }, params };
  const window = {
    igroute: route, location: { pathname: "/stories/example/" },
    ___xf: key => key === "CometRouterRouteContext" ? route : { apiGet },
    require: () => ({ apiGet }),
  };
  let dialog;
  const react = {
    useContext: value => value, memo: component => component,
    useRef: () => ({ current: { show: options => { dialog = options; } } }),
  };
  const jsx = (_, props) => props;
  const adapter = load(window, helpers, react, { jsx, jsxs: jsx }, { message: { info() {} } },
    () => ({ graphqlRequest }), details, { error() {} });
  return {
    token: adapter.route.getCollectionIdAndFolderNameByRoute().collectionId,
    query: adapter.route.fetchQueryForDownloadWholeAlbum,
    loadReel: adapter.loadHighlightItems,
    openHighlights(ids) {
      adapter.bulk({ highlightsId: ids }).children[0].children.onClick();
      return dialog;
    },
  };
}

const item = id => ({ id, user: { username: "example", full_name: "Example" } });
const saved = (id, next) => ({ data: {
  items: [{ media: item(id) }], more_available: Boolean(next), next_max_id: next,
} });

test("Saved routes distinguish tokenless All Posts from a named collection and replay input cursors", async () => {
  const calls = [];
  const apiGet = async (url, { query, path }) => {
    calls.push([url, query.max_id, path?.id]);
    return saved("post", "next");
  };
  const all = harness("SavedCollectionPage", { slug: "all-posts" }, { apiGet });
  assert.equal(all.token, "");
  assert.deepEqual((await all.query({})).items[0].saveFolderPath, ["Saved", "All Posts"]);
  const named = harness("SavedCollectionPage", { slug: "travel", collection_id: "7" }, { apiGet });
  assert.equal(named.token, "7_travel");
  const page = await named.query({ nextParams: { maxId: "old" }, resumeCursor: "resume" });
  assert.deepEqual(page.items[0].saveFolderPath, ["Saved", "travel"]);
  assert.equal(page.needSavedCursor, "resume");
  assert.deepEqual(page.nextParams, { maxId: "next" });
  assert.deepEqual(calls, [
    ["/api/v1/feed/saved/posts/", undefined, undefined],
    ["/api/v1/feed/collection/{id}/posts/", "resume", "7"],
  ]);
});

test("profile Saved lists collections across pages and resets pagination between folders", async () => {
  const calls = [];
  const collection = id => ({ collection_id: id, collection_name: "set/" + id, collection_media_count: 2 });
  const { token, query } = harness("profilePage", { tab: "saved" }, {
    apiGet: async (url, { query, path }) => {
      calls.push([path?.id, query.max_id]);
      if (url === "/api/v1/collections/list/") return { data: {
        items: query.max_id ? [collection("b")] : [collection("ALL_MEDIA_AUTO_COLLECTION"), collection("a")],
        more_available: !query.max_id, next_max_id: "list2",
      } };
      return saved(path.id, path.id === "a" && !query.max_id ? "page2" : undefined);
    },
  });
  assert.equal(token, "");
  const first = await query({});
  const second = await query({ nextParams: first.nextParams });
  const last = await query({ nextParams: second.nextParams });
  assert.deepEqual([first, second, last].map(page => page.items[0].saveFolderPath[1]), ["seta", "seta", "setb"]);
  assert.equal(last.ifHaveMore, false);
  assert.deepEqual(calls, [[undefined, undefined], [undefined, "list2"], ["a", undefined], ["a", "page2"], ["b", undefined]]);
});

test("hashtag grids deduplicate across layouts and carry rank tokens only in page parameters", async () => {
  const calls = [];
  const { token, query } = harness("KeywordSearchExplorePage", { q: "test/tag" }, {
    apiGet: async (_, { query }) => {
      calls.push(query);
      return { data: { media_grid: {
        sections: [{ layout_content: {
          medias: [{ media: item("1") }], media: [item("1"), item("2")],
          two_by_two_item: { channel: { media: item("3") } },
        } }],
        has_more: calls.length === 1, next_max_id: "next", rank_token: "rank",
      } } };
    },
  });
  assert.equal(token, "testtag");
  const first = await query({ resumeCursor: "resume" });
  assert.deepEqual(first.items.map(media => media.id), ["1", "2", "3"]);
  assert.equal(first.needSavedCursor, undefined);
  const last = await query({ nextParams: first.nextParams });
  assert.equal(last.needSavedCursor, "next");
  assert.equal(last.ifHaveMore, false);
  assert.deepEqual(calls, [{ query: "test/tag", next_max_id: "resume" },
    { query: "test/tag", next_max_id: "next", rank_token: "rank" }]);
});

function tagged(details) {
  return harness("profilePage", { tab: "tagged" }, {
    details,
    graphqlRequest: async options => {
      assert.deepEqual(options.afterArgs({}), { user_id: "42", after: "start" });
      return [{ data: { xdt_api__v1__usertags__user_id__feed_connection: {
        edges: ["1", "2"].map(id => ({ node: { id, image_versions2: { candidates: [{ url: id + ".jpg" }] } } })),
        page_info: { end_cursor: "", has_next_page: false },
      } } }];
    },
  });
}

test("tagged previews are drained one at a time and history skips avoid detail calls", async () => {
  const calls = [];
  const { token, query } = tagged(async id => { calls.push(id); return [item(id)]; });
  assert.equal(token, "42_tagged");
  const page = await query({ resumeCursor: "start" });
  assert.equal(page.needSavedCursor, "start");
  assert.deepEqual(page.items, []);
  const skip = await query({ nextParams: page.nextParams, configs: { isSkipDownloadedFile: true },
    methods: { isFileIdDownloaded: id => id === "1" } });
  assert.equal(skip.items[0].status, "skip");
  assert.equal(skip.skipWaiting, true);
  const last = await query({ nextParams: skip.nextParams });
  assert.equal(last.ifHaveMore, false);
  assert.deepEqual(calls, ["2"]);
});

test("known defect: tagged detail rejection returns an error preview instead of propagating the restriction", async () => {
  const { query } = tagged(async () => { throw Object.assign(Error("restricted"), { status: 429 }); });
  const page = await query({ resumeCursor: "start" });
  const result = await query({ nextParams: page.nextParams });
  assert.equal(result.items[0].status, "error");
  assert.equal(result.items[0].uri, "1.jpg");
  assert.equal(result.pauseError, undefined);
});

test("Story selection uses the supplied reel ID and ignores unrelated reels", async () => {
  const { loadReel } = harness("", {}, { apiGet: async (_, { query }) => {
    assert.deepEqual(query.reel_ids, ["42"]);
    return { reels_media: [{ id: "other", items: [] }, { id: "42", items: [item("3")] }] };
  } });
  const [media] = await loadReel("42");
  assert.equal(media.pk, "3");
  assert.equal(media.authorName, "example");
});

test("bulk Highlights consume the pending ID before a failed request", async () => {
  const { openHighlights } = harness("", {}, { apiGet: async (_, { query }) => {
    const [id] = query.reel_ids;
    if (id === "b") throw Error("offline");
    return { data: { reels: { [id]: { title: id, user: item(id).user, items: [item(id)] } } } };
  } });
  const dialog = openHighlights(["a", "b", "c"]);
  assert.equal(dialog.collectionId, "");
  const first = await dialog.fetchQuery({});
  assert.equal(first.items[0].authorName, "example");
  assert.deepEqual(first.nextParams.highlights, [{ id: "b" }, { id: "c" }]);
  await assert.rejects(dialog.fetchQuery({ nextParams: first.nextParams }), /offline/);
  assert.deepEqual(first.nextParams.highlights, [{ id: "c" }]);
});
