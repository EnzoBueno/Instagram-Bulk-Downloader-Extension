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

function createSegmentIndex() {
  const buffer = new ArrayBuffer(56);
  const view = new DataView(buffer);
  view.setUint32(0, 56);
  view.setUint32(4, 0x73696478);
  view.setUint8(8, 0);
  view.setUint32(16, 1000);
  view.setUint32(20, 0);
  view.setUint32(24, 5);
  view.setUint16(30, 2);
  view.setUint32(32, 20);
  view.setUint32(36, 1000);
  view.setUint32(40, 0);
  view.setUint32(44, 30);
  view.setUint32(48, 2000);
  view.setUint32(52, 0);
  return buffer;
}

function toArrayBuffer(bytes) {
  return Uint8Array.from(bytes).buffer;
}

test("fetches initialization, index, and media segments using inclusive URL ranges", async () => {
  const requests = [];
  const segmentIndex = createSegmentIndex();
  const responses = new Map([
    ["bytestart=0&byteend=9", toArrayBuffer([1, 2])],
    ["bytestart=10&byteend=65", segmentIndex],
    ["bytestart=71&byteend=90", toArrayBuffer([3])],
    ["bytestart=91&byteend=120", toArrayBuffer([4, 5])],
  ]);
  const context = vm.createContext({
    __esuitFetch: async (url, options, operationName, mediaId) => {
      requests.push({ url, options, operationName, mediaId });
      const body = [...responses].find(([range]) => url.includes(range))?.[1];
      assert.ok(body, `Unexpected range request: ${url}`);
      return { arrayBuffer: async () => body };
    },
    scheduleMergeStatusClose() {},
    showMergeStatus() {},
  });

  vm.runInContext(
    `${between(
      extensionSource,
      "async function fetchSegmentedMedia(",
      "const L = t.createContext(null);",
    )}
     this.fetchSegmentedMedia = fetchSegmentedMedia;`,
    context,
  );

  const segments = await context.fetchSegmentedMedia(
    "https://cdn.example.test/video.mp4?token=abc",
    {
      Initialization: { range: "0-9" },
      indexRange: "10-65",
    },
    "audio",
    "media-123",
  );

  assert.deepEqual(
    requests.map(({ url, operationName, mediaId }) => ({
      url,
      operationName,
      mediaId,
    })),
    [
      {
        url: "https://cdn.example.test/video.mp4?token=abc&bytestart=0&byteend=9",
        operationName: "media_segment_download",
        mediaId: "media-123",
      },
      {
        url: "https://cdn.example.test/video.mp4?token=abc&bytestart=10&byteend=65",
        operationName: "media_segment_download",
        mediaId: "media-123",
      },
      {
        url: "https://cdn.example.test/video.mp4?token=abc&bytestart=71&byteend=90",
        operationName: "media_segment_download",
        mediaId: "media-123",
      },
      {
        url: "https://cdn.example.test/video.mp4?token=abc&bytestart=91&byteend=120",
        operationName: "media_segment_download",
        mediaId: "media-123",
      },
    ],
  );
  assert.deepEqual(
    Array.from(segments, (segment) =>
      Array.from(new Uint8Array(segment)),
    ),
    [[1, 2], Array.from(new Uint8Array(segmentIndex)), [3], [4, 5]],
  );
});

test("saves the fetched blob and awaits both writable operations", async () => {
  const events = [];
  const responseBlob = new Blob(["synthetic-media"], { type: "image/jpeg" });
  const context = vm.createContext({
    __esuitFetch: async (uri, options, operationName, mediaId) => {
      events.push(["fetch", uri, options, operationName, mediaId]);
      return {
        async blob() {
          events.push("blob");
          return responseBlob;
        },
      };
    },
  });
  const directoryHandle = {
    async getFileHandle(filename, options) {
      events.push([
        "file",
        filename,
        JSON.parse(JSON.stringify(options)),
      ]);
      return {
        async createWritable() {
          events.push("create-writable");
          return {
            async write(blob) {
              events.push(["write", blob.size, blob.type]);
            },
            async close() {
              events.push("close");
            },
          };
        },
      };
    },
  };

  vm.runInContext(
    `${between(
      extensionSource,
      "async function saveMediaBlob(",
      "function resolveMediaFolderSegments(",
    )}
     this.saveMediaBlob = saveMediaBlob;`,
    context,
  );

  await context.saveMediaBlob(
    "https://cdn.example.test/image.jpg",
    "Creator/image.jpg",
    directoryHandle,
    "media-123",
  );

  assert.deepEqual(events, [
    [
      "fetch",
      "https://cdn.example.test/image.jpg",
      undefined,
      "individual_media_download",
      "media-123",
    ],
    "blob",
    ["file", "Creator/image.jpg", { create: true }],
    "create-writable",
    ["write", responseBlob.size, responseBlob.type],
    "close",
  ]);
});

test("converts image blobs through canvas and releases temporary resources", async () => {
  const events = [];
  let createdCanvas;
  const document = {
    createElement(tagName) {
      assert.equal(tagName, "canvas");
      createdCanvas = {
        getContext(contextType) {
          assert.equal(contextType, "2d");
          return {
            drawImage(image, x, y) {
              events.push(["draw-image", image.src, x, y]);
            },
          };
        },
        toBlob(callback, format, quality) {
          events.push(["to-blob", format, quality]);
          callback(new Blob(["converted"], { type: format }));
        },
        remove() {
          events.push("remove-canvas");
        },
      };
      return createdCanvas;
    },
  };
  class SyntheticImage {
    width = 3;
    height = 2;
    onload;

    get src() {
      return this.source;
    }

    set src(value) {
      this.source = value;
      this.onload();
    }

    remove() {
      events.push("remove-image");
    }
  }
  const URLApi = {
    createObjectURL(blob) {
      events.push(["create-url", blob.type]);
      return "blob:synthetic-image";
    },
    revokeObjectURL(url) {
      events.push(["revoke-url", url]);
    },
  };
  const context = vm.createContext({
    Blob,
    Image: SyntheticImage,
    URL: URLApi,
    document,
  });

  vm.runInContext(
    `${between(
      extensionSource,
      "async function convertImageBlobToFormat(",
      "let pendingMergingVideoFreeTryCount =",
    )}
     this.convertImageBlobToFormat = convertImageBlobToFormat;`,
    context,
  );

  const sourceBlob = new Blob(["source"], { type: "image/jpeg" });
  const convertedBlob = await context.convertImageBlobToFormat(
    sourceBlob,
    "image/webp",
  );

  assert.equal(convertedBlob.type, "image/webp");
  assert.equal(createdCanvas.width, 3);
  assert.equal(createdCanvas.height, 2);
  assert.deepEqual(events, [
    ["create-url", "image/jpeg"],
    ["draw-image", "blob:synthetic-image", 0, 0],
    ["to-blob", "image/webp", 0.95],
    ["revoke-url", "blob:synthetic-image"],
    "remove-canvas",
    "remove-image",
  ]);
  assert.equal(
    await context.convertImageBlobToFormat(sourceBlob, "image/jpeg"),
    sourceBlob,
  );
});
