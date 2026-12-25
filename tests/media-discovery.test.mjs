import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(new URL("../injects/index.js", import.meta.url), "utf8");
const start = source.indexOf('const mediaApiModuleName = "PolarisInstapi"');
const end = source.indexOf("function BulkHighlightsButton(", start);
assert.ok(start >= 0 && end > start);
const load = Function("window", "e", "po", "__esuitLogRequestFailure", "console",
  source.slice(start, end) + "\nreturn { fetchDetails: fetchInstagramMediaDetails, normalize: normalizeInstagramMediaList };");

const types = { IMAGE: 1, VIDEO: 2, CAROUSEL_V2: 8 };
const helpers = {
  get(object, path, fallback) {
    const value = path.split(".").reduce((item, key) => item?.[key], object);
    return value === undefined ? fallback : value;
  },
  pick(object, keys) {
    return Object.fromEntries(keys.filter(key => key in object).map(key => [key, object[key]]));
  },
};

function harness(apiGet, parseManifest = () => ({})) {
  const warnings = [], failures = [];
  const window = {
    ___xf(name) {
      if (name === "PolarisInstapi") return { apiGet };
      assert.equal(name, "PolarisMediaConstants");
      return { MediaTypes: types };
    },
  };
  const actions = load(window, helpers, parseManifest, (...args) => failures.push(args),
    { warn: (...args) => warnings.push(args) });
  return { ...actions, warnings, failures };
}

const candidate = (url, width, height) => ({ url, width, height });
const photo = pk => ({
  pk, media_type: types.IMAGE,
  image_versions2: { candidates: [candidate("photo.jpg", 800, 600)] },
});
const clip = pk => ({
  ...photo(pk), media_type: types.VIDEO,
  video_versions: [candidate("clip.mp4", 1080, 1920)],
});

test("detail retrieval maps author metadata and preserves exact photo IDs and URL preferences", async () => {
  const item = {
    ...photo("9007199254740993"), id: "different", code: "post", taken_at: 123,
    user: { username: "example", full_name: "Example Author" },
  };
  const candidates = item.image_versions2.candidates;
  candidates.push(candidate("large-square.jpg", 2000, 2000), candidate("small.jpg", 40, 20),
    candidate("square.jpg", 100, 100));
  const { fetchDetails } = harness(async path => {
    assert.equal(path, "/api/v1/media/123_456/info/");
    return { data: { items: [item] } };
  });
  assert.deepEqual(await fetchDetails("123_456"), [{
    id: item.pk, uri: "photo.jpg", thumbnail: "square.jpg", code: "post",
    authorName: "example", fullName: "Example Author", isVideo: false,
    createdAt: 123, status: "waiting", carouselIndex: 1, hightestSource: undefined,
  }]);
  assert.deepEqual(candidates.map(item => item.url),
    ["square.jpg", "large-square.jpg", "small.jpg", "photo.jpg"]);
});

test("videos prefer original audio, fall back to music and require both DASH streams", () => {
  const video = { uri: "video" }, audio = { uri: "audio" };
  const { normalize } = harness(undefined, manifest =>
    manifest === "paired" ? { video, audio } : { video });
  const music_info = { music_asset_info: { progressive_download_url: "music.m4a", title: "Music" } };
  const original_sound_info = { progressive_download_url: "original.m4a", original_audio_title: "Original" };
  const first = { ...clip(1), video_dash_manifest: "paired", clips_metadata: { original_sound_info, music_info } };
  first.video_versions.push(candidate("square.mp4", 2000, 2000), candidate("small.mp4", 90, 160));
  first.image_versions2.candidates.push(candidate("poster.jpg", 1280, 720));
  const [original, music] = normalize([first, { ...clip(2), clips_metadata: { music_info } }]);
  assert.equal(original.uri, "clip.mp4");
  assert.equal(original.thumbnail, "poster.jpg");
  assert.deepEqual(original.hightestSource, { video, audio });
  assert.equal(original.audioUrl, "original.m4a");
  assert.equal(original.audioTitle, "Original");
  assert.equal(music.hightestSource, undefined);
  assert.equal(music.audioUrl, "music.m4a");
  assert.equal(music.audioTitle, "Music");
});

test("mixed carousel keeps child IDs and positions, inheriting parent metadata across invalid siblings", () => {
  const { normalize, warnings } = harness();
  const parent = {
    pk: "parent", media_type: types.CAROUSEL_V2, taken_at: 123, code: "short",
    authorName: "example", fullName: "Example Author",
    carousel_media: [
      { ...photo("001"), taken_at: 999, code: "child", authorName: "other" },
      null, { ...clip(2), video_versions: [] }, clip("3_4"),
    ],
  };
  const items = normalize([parent, photo(5)]);
  assert.deepEqual(items.map(item => [item.id, item.carouselIndex, item.isVideo]),
    [["001", 1, false], ["3_4", 4, true], [5, 1, false]]);
  for (const item of items.slice(0, 2)) {
    assert.equal(item.code, "short");
    assert.equal(item.createdAt, 123);
    assert.equal(item.authorName, "example");
    assert.equal(item.fullName, "Example Author");
  }
  assert.equal(warnings.length, 2);
});

test("normalization rejects a non-list and skips malformed entries without losing later media", () => {
  const { normalize } = harness();
  assert.throws(() => normalize({}), /expected an array/);
  const items = normalize([
    null, false, { media_type: 99 }, { media_type: types.CAROUSEL_V2, carousel_media: [] },
    { ...photo(undefined), id: "no-pk" }, photo(""), photo(Infinity),
    { ...photo(1), image_versions2: { candidates: [{ url: "" }] } },
    { ...clip(2), image_versions2: {} }, { ...clip(3), video_versions: [] }, photo(4),
  ]);
  assert.deepEqual(items.map(item => item.id), [4]);
});

test("missing detail items yield an empty list while malformed lists and rejected requests propagate", async () => {
  assert.deepEqual(await harness(async () => ({ data: {} })).fetchDetails("1"), []);
  const malformed = harness(async () => ({ data: { items: {} } }));
  await assert.rejects(malformed.fetchDetails("1"), TypeError);
  assert.equal(malformed.failures.length, 1);
  for (const status of [401, 403, 429]) {
    const error = Object.assign(new Error("restricted"), { status });
    let calls = 0;
    const { fetchDetails, failures } = harness(async () => { calls++; throw error; });
    await assert.rejects(fetchDetails("2"), reason => reason === error);
    assert.equal(calls, 1);
    assert.deepEqual(failures, [["/api/v1/media/2/info/", "media_metadata_retrieval", "2", error]]);
  }
});
