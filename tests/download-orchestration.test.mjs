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

function media(id) {
  return {
    id,
    uri: `https://cdn.example.test/${id}.jpg`,
    status: "waiting",
    code: `code-${id}`,
    isVideo: false,
  };
}

function createPipelineHarness({
  concurrentDownloads = 2,
  downloadMedia,
  fetchQuery,
  isStopManually = false,
  isUseQuantityControl = false,
  pathname = "/synthetic/",
} = {}) {
  const contexts = new Map();
  const events = [];
  const delays = [];
  const photos = [];
  const statuses = [];
  const resumeUpdates = [];
  const fetchingStates = [];
  const lifecycle = {
    isStopManually: { current: isStopManually },
    photosArrRef: { current: photos },
    totalMediaFound: { current: 0 },
    setIsFetchingNextPageRef: async (value) => fetchingStates.push(value),
    appendPhotos: (items) => photos.push(...items),
    setScanComplete: (value) => events.push(["scan-complete", value]),
    setPhotoStatus: (id, status) => {
      statuses.push([id, status]);
      const item = photos.find((photo) => photo.id === id);
      if (item) item.status = status;
    },
    increaseProcessedCount: () => events.push(["processed"]),
  };
  const dialog = {
    fetchQueryRef: { current: fetchQuery },
    isUseQuantityControl,
    view: "synthetic",
  };
  const settings = { isSkipDownloadedFile: false, concurrentDownloads };
  const history = {
    isFileIdDownloaded: () => false,
    appendDownloadedFile: (id) => events.push(["history", id]),
  };
  const resume = {
    removeResumeCursor: async () => events.push(["resume-removed"]),
    updateResumeCursor: async (cursor) => resumeUpdates.push(cursor),
  };
  contexts.set({}, null);
  const appContext = {};
  const lifecycleContext = {};
  const historyContext = {};
  const resumeContext = {};
  const settingsContext = {};
  contexts.set(appContext, dialog);
  contexts.set(lifecycleContext, lifecycle);
  contexts.set(historyContext, history);
  contexts.set(resumeContext, resume);
  contexts.set(settingsContext, settings);

  const context = vm.createContext({
    Promise,
    console: {
      error() {},
      warn() {},
      log() {},
    },
    setTimeout(callback, delay) {
      delays.push(delay);
      callback();
      return 1;
    },
    window: {
      location: {
        href: "https://instagram.example.test/synthetic/",
        origin: "https://instagram.example.test",
        pathname,
      },
    },
    __esuitLogRequestFailure() {},
    __esuitAccount: () => "synthetic-account",
    __esuitSafeErrorMessage: (error) => error.message,
    __esuitErrorCategory: () => "synthetic",
    isHttp429Error: (error) => error?.status === 429,
    isInstagramRateLimitError: (error) => error?.status === 429,
    isAuthenticationRestriction: (error) =>
      error?.status === 401 || error?.status === 403,
    isGraphQLSchemaError: (error) => error?.graphqlSchema === true,
    createPausedDownload: (error, continuation) => ({
      ...continuation,
      error,
      retryAfterMs: null,
      resumeAt: null,
    }),
    isUsableMediaRecord: (item) =>
      !!item &&
      typeof item === "object" &&
      ((typeof item.id === "string" && item.id.length > 0) ||
        (typeof item.id === "number" && Number.isFinite(item.id))) &&
      typeof item.uri === "string" &&
      item.uri.length > 0,
    createAccountRequestThrottle: () => ({
      AvoidAccountRestrict: async () => events.push(["account-wait"]),
    }),
    createRequestDelayController: () => ({
      requestDelay: async () => events.push(["request-wait"]),
    }),
    createBulkMediaDownloader: () => ({
      download: async (item) => {
        if (downloadMedia) return downloadMedia(item, harness);
        item.status = "done";
        lifecycle.increaseProcessedCount();
        lifecycle.setPhotoStatus(item.id, "done");
      },
    }),
    createMediaQuantityGuard: () => ({
      quantityGuard: (result) => result,
    }),
    waitForSeconds: async () => {},
    t: {
      useContext: (contextRef) => contexts.get(contextRef),
      useRef: (current) => ({ current }),
    },
    DownloadDialogContext: appContext,
    DownloadLifecycleContext: lifecycleContext,
    DownloadHistoryContext: historyContext,
    ResumeCursorContext: resumeContext,
    DownloadSettingsContext: settingsContext,
  });

  vm.runInContext(
    `${between(extensionSource, "function isValidProfileReelsState(", "function createProfileReelsQueryAdapter(")}
     ${between(extensionSource, "function readProfileBothResume(", "function createInstagramCollectionQueryAdapter(")}
     ${between(
      extensionSource,
      "function createCollectionDownloadPipeline() {",
      "function Lr() {",
    )}
     this.createPipeline = createCollectionDownloadPipeline;`,
    context,
  );
  const pipeline = context.createPipeline();
  const harness = {
    contexts,
    dialog,
    events,
    delays,
    fetchingStates,
    history,
    lifecycle,
    photos,
    pipeline,
    resumeUpdates,
    statuses,
    settings,
  };
  return harness;
}

function createBulkMediaHarness(settingsOverrides = {}) {
  const contexts = new Map();
  const downloadCountRef = { current: 0 };
  const processedItems = [];
  const statuses = [];
  const generatedOptions = [];
  const appendedHistory = [];
  const contextValues = {
    lifecycle: {
      downloadCountRef,
      setPhotoStatus: (id, status) => statuses.push([id, status]),
      resumeDownloadPayload: { current: { lastIndex: 5 } },
      increaseProcessedCount: () => processedItems.push("processed"),
    },
    settings: {
      isGenFolder: true,
      formatType: "image/png",
      isSplitFolder: true,
      filenameFormats: "-**file id**-",
      isSkipDownloadedFile: true,
      downloadType: "ImagesOnly",
      isDownloadVideoThumbnail: true,
      isMergingVideo: true,
      getFeatureLimitProcessTimeValue: () => "synthetic-feature-value",
      ...settingsOverrides,
    },
    history: {
      isFileIdDownloaded: (id) => id === "already-downloaded",
      appendDownloadedFile: (id) => appendedHistory.push(id),
    },
    dialog: { folderName: "synthetic-folder" },
  };
  const refs = {
    DownloadLifecycleContext: {},
    DownloadSettingsContext: {},
    DownloadHistoryContext: {},
    DownloadDialogContext: {},
  };
  contexts.set(
    refs.DownloadLifecycleContext,
    contextValues.lifecycle,
  );
  contexts.set(
    refs.DownloadSettingsContext,
    contextValues.settings,
  );
  contexts.set(
    refs.DownloadHistoryContext,
    contextValues.history,
  );
  contexts.set(
    refs.DownloadDialogContext,
    contextValues.dialog,
  );

  const context = vm.createContext({
    t: { useContext: (contextRef) => contexts.get(contextRef) },
    DownloadLifecycleContext: refs.DownloadLifecycleContext,
    DownloadSettingsContext: refs.DownloadSettingsContext,
    DownloadHistoryContext: refs.DownloadHistoryContext,
    DownloadDialogContext: refs.DownloadDialogContext,
    DownloadType: {
      BOTH: "both",
      IMAGES_ONLY: "ImagesOnly",
      AUDIO_ONLY: "AudioOnly",
    },
    generateAndSaveMedia: async (options) => generatedOptions.push(options),
    waitForSeconds: async () => {},
  });
  vm.runInContext(
    `${between(
      extensionSource,
      "function createBulkMediaDownloader() {",
      "async function generateAndSaveMedia(options) {",
    )}
     this.createDownloader = createBulkMediaDownloader;`,
    context,
  );
  return {
    appendedHistory,
    contextValues,
    downloadCountRef,
    downloader: context.createDownloader(),
    generatedOptions,
    processedItems,
    statuses,
  };
}

function createProgressReader({
  fetchingCountByPhotosCountValue = 5,
  fetchingCountType = 1,
  processed = 0,
  scanComplete = false,
  totalMediaFound = 0,
} = {}) {
  const contexts = new Map();
  const lifecycleContext = {};
  const settingsContext = {};
  contexts.set(lifecycleContext, {
    totalMediaFound: { current: totalMediaFound },
    scanComplete: { current: scanComplete },
    processedCountRef: { current: processed },
  });
  contexts.set(settingsContext, {
    fetchingCountType,
    fetchingCountByPhotosCountValue,
  });
  const context = vm.createContext({
    t: { useContext: (contextRef) => contexts.get(contextRef) },
    DownloadLifecycleContext: lifecycleContext,
    DownloadSettingsContext: settingsContext,
    FetchingCountType: { BY_PHOTOS_COUNT: 1 },
  });
  vm.runInContext(
    `${between(
      extensionSource,
      "function getBulkDownloadProgress() {",
      "function BulkDownloadProgress(progressProps) {",
    )}
     this.readProgress = getBulkDownloadProgress;`,
    context,
  );
  return context.readProgress;
}

function createRequestDelayControllerHarness({
  isFullSpeed = false,
  requestDelay = 0,
} = {}) {
  const events = [];
  const contexts = new Map();
  const settingsContext = {};
  const lifecycleContext = {};
  contexts.set(settingsContext, { isFullSpeed, requestDelay });
  contexts.set(lifecycleContext, {
    setRequestDelayMsRef: (value) => events.push(["delay-status", value]),
  });
  const context = vm.createContext({
    Promise,
    setTimeout(callback, delay) {
      events.push(["timer", delay]);
      callback();
      return 1;
    },
    t: { useContext: (contextRef) => contexts.get(contextRef) },
    DownloadSettingsContext: settingsContext,
    DownloadLifecycleContext: lifecycleContext,
  });
  vm.runInContext(
    `${between(
      extensionSource,
      "function createRequestDelayController() {",
      "function createCollectionDownloadPipeline() {",
    )}
     this.createDelayController = createRequestDelayController;`,
    context,
  );
  return { controller: context.createDelayController(), events };
}

test("bulk collection paging waits for the bounded media queue and completes resume state", async () => {
  const pages = [
    {
      items: [media("one"), media("two"), media("three")],
      ifHaveMore: true,
      nextParams: "page-two",
      needSavedCursor: "saved-cursor-one",
    },
    {
      items: [media("four")],
      ifHaveMore: false,
      nextParams: null,
    },
  ];
  const queries = [];
  let activeDownloads = 0;
  let maximumActiveDownloads = 0;
  const harness = createPipelineHarness({
    concurrentDownloads: 2,
    fetchQuery: async (query) => {
      queries.push(query);
      return pages.shift();
    },
    downloadMedia: async (item, state) => {
      activeDownloads += 1;
      maximumActiveDownloads = Math.max(
        maximumActiveDownloads,
        activeDownloads,
      );
      await Promise.resolve();
      item.status = "done";
      state.lifecycle.setPhotoStatus(item.id, "done");
      state.lifecycle.increaseProcessedCount();
      activeDownloads -= 1;
    },
  });

  await harness.pipeline.startFetchAndDownload(null);

  assert.equal(queries.length, 2);
  assert.equal(queries[0].nextParams, null);
  assert.equal(queries[0].configs.isSkipDownloadedFile, false);
  assert.equal(queries[1].nextParams, "page-two");
  assert.equal(maximumActiveDownloads, 2);
  assert.equal(harness.lifecycle.totalMediaFound.current, 4);
  assert.deepEqual(harness.photos.map((item) => item.id), [
    "one",
    "two",
    "three",
    "four",
  ]);
  assert.deepEqual(harness.fetchingStates, [true, false, true, false]);
  assert.deepEqual(harness.resumeUpdates, ["saved-cursor-one"]);
  assert.equal(
    harness.events.filter((event) => event[0] === "processed").length,
    4,
  );
  assert.equal(
    harness.events.filter((event) => event[0] === "scan-complete").at(-1)[1],
    true,
  );
  assert.equal(
    harness.events.filter((event) => event[0] === "resume-removed").length,
    1,
  );
  assert.equal(
    harness.events.filter((event) => event[0] === "account-wait").length,
    1,
  );
  assert.equal(
    harness.events.filter((event) => event[0] === "request-wait").length,
    1,
  );
});

test("manual cancellation stops scheduling remaining items and later pages", async () => {
  const queries = [];
  const harness = createPipelineHarness({
    concurrentDownloads: 1,
    fetchQuery: async (query) => {
      queries.push(query);
      return {
        items: [media("first"), media("second"), media("third")],
        ifHaveMore: true,
        nextParams: "page-two",
      };
    },
    downloadMedia: async (item, state) => {
      item.status = "done";
      state.lifecycle.setPhotoStatus(item.id, "done");
      state.lifecycle.increaseProcessedCount();
      state.lifecycle.isStopManually.current = true;
    },
  });

  await harness.pipeline.startFetchAndDownload(null);

  assert.equal(queries.length, 1);
  assert.deepEqual(
    harness.photos.map((item) => item.status),
    ["done", "waiting", "waiting"],
  );
  assert.equal(
    harness.events.some(
      (event) => event[0] === "scan-complete" && event[1] === true,
    ),
    false,
  );
  assert.equal(
    harness.events.some((event) => event[0] === "resume-removed"),
    false,
  );
});

test("manual cancellation with queued media retains the last checkpoint", async () => {
  const harness = createPipelineHarness({
    concurrentDownloads: 1,
    fetchQuery: async () => ({
      items: [media("first"), media("second")],
      ifHaveMore: false,
      nextParams: null,
    }),
    downloadMedia: async (item, state) => {
      item.status = "done";
      state.lifecycle.setPhotoStatus(item.id, "done");
      state.lifecycle.increaseProcessedCount();
      state.lifecycle.isStopManually.current = true;
    },
  });

  await harness.pipeline.startFetchAndDownload(null);

  assert.deepEqual(
    harness.photos.map((item) => item.status),
    ["done", "waiting"],
  );
  assert.equal(
    harness.events.some(([name, value]) => name === "scan-complete" && value),
    false,
  );
  assert.equal(
    harness.events.filter((event) => event[0] === "resume-removed").length,
    0,
  );
});

test("a media HTTP 429 pauses the queue and resumes pending synthetic media", async () => {
  let shouldPause = true;
  const harness = createPipelineHarness({
    concurrentDownloads: 1,
    fetchQuery: async () => ({
      items: [media("first"), media("second")],
      ifHaveMore: false,
      nextParams: null,
    }),
    downloadMedia: async (item, state) => {
      if (shouldPause) {
        shouldPause = false;
        const error = new Error("synthetic rate limit");
        error.status = 429;
        throw error;
      }
      item.status = "done";
      state.lifecycle.setPhotoStatus(item.id, "done");
      state.lifecycle.increaseProcessedCount();
    },
  });

  await harness.pipeline.startFetchAndDownload(null);
  const pausedState = harness.pipeline.getPauseState();

  assert.equal(pausedState.kind, "media");
  assert.equal(pausedState.error.status, 429);
  assert.deepEqual(
    pausedState.items.map((item) => item.id),
    ["first", "second"],
  );
  assert.equal(harness.lifecycle.totalMediaFound.current, 2);
  assert.equal(
    harness.events.some(
      (event) => event[0] === "scan-complete" && event[1] === true,
    ),
    false,
  );

  await harness.pipeline.resumePaused();

  assert.equal(harness.pipeline.getPauseState(), null);
  assert.deepEqual(
    harness.photos.map((item) => item.status),
    ["done", "done"],
  );
  assert.equal(
    harness.events.filter((event) => event[0] === "processed").length,
    2,
  );
  assert.equal(
    harness.events.filter((event) => event[0] === "scan-complete").at(-1)[1],
    true,
  );
});

test("non-rate-limit media failures retry three times and enter the skipped summary", async () => {
  let attempts = 0;
  const harness = createPipelineHarness({
    concurrentDownloads: 1,
    fetchQuery: async () => ({
      items: [media("failed")],
      ifHaveMore: false,
      nextParams: null,
    }),
    downloadMedia: async () => {
      attempts += 1;
      throw new Error("synthetic media failure");
    },
  });

  await harness.pipeline.startFetchAndDownload(null);

  const skipped = harness.pipeline.getSkipped();
  assert.equal(attempts, 3);
  assert.equal(skipped.length, 1);
  assert.equal(skipped[0].postId, "failed");
  assert.equal(skipped[0].attempts, 3);
  assert.deepEqual(
    harness.statuses.filter(([id]) => id === "failed"),
    [["failed", "error"]],
  );
  assert.equal(
    harness.events.filter((event) => event[0] === "processed").length,
    1,
  );
  assert.deepEqual(harness.delays, [500, 1000]);
  assert.equal(
    harness.events.filter((event) => event[0] === "scan-complete").at(-1)[1],
    true,
  );
  assert.equal(
    harness.events.filter((event) => event[0] === "resume-removed").length,
    1,
  );
  assert.equal(skipped[0].errorMessage, "synthetic media failure");
  assert.equal(skipped[0].errorCategory, "synthetic");
  assert.equal(skipped[0].operation, "individual_media_download");
  assert.equal(
    skipped[0].postUrl,
    "https://www.instagram.com/p/code-failed/",
  );
});

test("collection enumeration retries transient failures twice before succeeding", async () => {
  let attempts = 0;
  const harness = createPipelineHarness({
    fetchQuery: async () => {
      attempts += 1;
      if (attempts < 3) throw new Error("temporary enumeration failure");
      return { items: [], ifHaveMore: false, nextParams: null };
    },
  });

  await harness.pipeline.startFetchAndDownload(null);

  assert.equal(attempts, 3);
  assert.deepEqual(harness.delays, [500, 1000]);
  assert.equal(
    harness.events.filter((event) => event[0] === "scan-complete").at(-1)[1],
    true,
  );
});

test("collection enumeration propagates a transient error after three total attempts", async () => {
  let attempts = 0;
  const harness = createPipelineHarness({
    fetchQuery: async () => {
      attempts += 1;
      throw new Error("persistent enumeration failure");
    },
  });

  await assert.rejects(
    harness.pipeline.startFetchAndDownload(null),
    /persistent enumeration failure/,
  );

  assert.equal(attempts, 3);
  assert.deepEqual(harness.delays, [500, 1000]);
  assert.deepEqual(harness.fetchingStates, [true, false]);
  assert.equal(
    harness.events.some((event) => event[0] === "resume-removed"),
    false,
  );
  assert.equal(
    harness.events.some((event) => event[0] === "scan-complete"),
    false,
  );
});

test("GraphQL schema enumeration errors terminate without retrying", async () => {
  let attempts = 0;
  const schemaError = {
    message: "GraphQL validation failed",
    graphqlSchema: true,
  };
  const harness = createPipelineHarness({
    fetchQuery: async () => {
      attempts += 1;
      throw schemaError;
    },
  });

  await assert.rejects(
    harness.pipeline.startFetchAndDownload(null),
    (error) => error === schemaError,
  );

  assert.equal(attempts, 1);
  assert.deepEqual(harness.delays, []);
  assert.deepEqual(harness.fetchingStates, [true, false]);
  assert.equal(
    harness.events.some((event) => event[0] === "resume-removed"),
    false,
  );
});

test("enumeration authentication pauses retain the existing boolean continuation defect", async () => {
  const queries = [];
  const harness = createPipelineHarness({
    fetchQuery: async (query) => {
      queries.push(query);
      if (queries.length === 1) {
        const error = new Error("authentication required");
        error.status = 401;
        throw error;
      }
      return { items: [], ifHaveMore: false, nextParams: null };
    },
    pathname: "/saved/collection/",
  });

  await harness.pipeline.startFetchAndDownload(
    { maxId: "page-two" },
    "saved-cursor",
  );
  const pausedState = harness.pipeline.getPauseState();

  assert.equal(pausedState.kind, "enumeration");
  assert.equal(pausedState.error.status, 401);
  assert.equal(pausedState.nextParams, true);
  assert.equal(pausedState.resumeCursor, "saved-cursor");

  await harness.pipeline.resumePaused();

  assert.equal(queries.length, 2);
  assert.equal(queries[1].nextParams, true);
  assert.equal(queries[1].resumeCursor, "saved-cursor");
});

test("authentication during media download pauses without retry and resumes pending items", async () => {
  let mediaAttempts = 0;
  const harness = createPipelineHarness({
    concurrentDownloads: 1,
    fetchQuery: async () => ({
      items: [media("auth-paused"), media("waiting")],
      ifHaveMore: false,
      nextParams: null,
    }),
    downloadMedia: async (item, state) => {
      mediaAttempts += 1;
      if (item.id === "auth-paused" && mediaAttempts === 1) {
        const error = new Error("checkpoint_required");
        error.status = 403;
        throw error;
      }
      item.status = "done";
      state.lifecycle.setPhotoStatus(item.id, "done");
      state.lifecycle.increaseProcessedCount();
    },
  });

  await harness.pipeline.startFetchAndDownload(null);
  const pausedState = harness.pipeline.getPauseState();

  assert.equal(pausedState.kind, "media");
  assert.equal(pausedState.error.status, 403);
  assert.deepEqual(
    pausedState.items.map((item) => item.id),
    ["auth-paused", "waiting"],
  );
  assert.deepEqual(harness.delays, []);

  await harness.pipeline.resumePaused();

  assert.equal(harness.pipeline.getPauseState(), null);
  assert.deepEqual(
    harness.photos.map((item) => item.status),
    ["done", "done"],
  );
  assert.equal(
    harness.events.filter((event) => event[0] === "scan-complete").at(-1)[1],
    true,
  );
});

test("tagged detail restrictions with queued siblings schedule no rejected file or history entry", async () => {
  for (const status of [401, 403, 429]) {
    const rejected = media("tagged-rejected");
    const sibling = media("tagged-sibling");
    let queryCount = 0;
    const harness = createPipelineHarness({
      concurrentDownloads: 1,
      fetchQuery: async () => {
        queryCount += 1;
        if (queryCount === 1) {
          return {
            items: [],
            pauseError: Object.assign(Error("tagged detail restriction"), { status }),
            nextParams: {
              endCursor: "tagged-page",
              needFetchPost: [rejected, sibling],
            },
            ifHaveMore: true,
          };
        }
        return {
          items: [sibling],
          ifHaveMore: false,
          nextParams: null,
        };
      },
      downloadMedia: async (item, state) => {
        item.status = "done";
        state.lifecycle.setPhotoStatus(item.id, "done");
        state.lifecycle.increaseProcessedCount();
        state.history.appendDownloadedFile(item.id);
      },
    });

    await harness.pipeline.startFetchAndDownload(null);
    const pausedState = harness.pipeline.getPauseState();

    assert.equal(pausedState.kind, "enumeration");
    assert.equal(pausedState.error.status, status);
    assert.equal(harness.photos.length, 0);
    assert.equal(harness.events.some((event) => event[0] === "history"), false);

    await harness.pipeline.resumePaused();

    assert.equal(harness.photos.length, 1);
    assert.equal(harness.photos[0].id, "tagged-sibling");
    assert.equal(
      harness.events.some(
        (event) => event[0] === "history" && event[1] === "tagged-rejected",
      ),
      false,
    );
  }
});

test("bulk item processing honors history and media filters before generating files", async () => {
  const harness = createBulkMediaHarness();

  await harness.downloader.download(media("already-downloaded"));
  await harness.downloader.download({
    ...media("video"),
    isVideo: true,
  });
  await harness.downloader.download(media("new-image"));

  assert.deepEqual(harness.statuses, [
    ["already-downloaded", "skip"],
    ["video", "skip"],
    ["new-image", "done"],
  ]);
  assert.equal(harness.downloadCountRef.current, 1);
  assert.deepEqual(harness.appendedHistory, ["new-image"]);
  assert.equal(harness.generatedOptions.length, 1);
  assert.equal(harness.generatedOptions[0].index, 6);
  assert.equal(
    harness.generatedOptions[0].filenameFormats,
    "-**file id**-",
  );
  assert.equal(harness.generatedOptions[0].formatType, "image/png");
  assert.equal(harness.generatedOptions[0].isGenFolder, true);
  assert.equal(harness.generatedOptions[0].isSplitFolder, true);
  assert.equal(harness.generatedOptions[0].folderName, "synthetic-folder");
  assert.equal(harness.generatedOptions[0].isDirect, false);
  assert.equal(harness.processedItems.length, 3);
});

test("individual downloads use saved settings and process media sequentially", async () => {
  const settings = {
    filenameFormats: "-**file id**-",
    formatType: "image/webp",
    isGenFolder: true,
    isSplitFolder: false,
    isDownloadVideoThumbnail: true,
    isMergingVideo: false,
  };
  const events = [];
  const generatedOptions = [];
  const messageApi = { success: (message) => events.push(["success", message]) };
  const context = vm.createContext({
    t: { useContext: () => ({ messageApi }) },
    L: {},
    fetchInstagramMediaDetails: async () => [media("one"), media("two")],
    pe: () => ({
      send: async (action) => {
        events.push(["message", action]);
        return settings;
      },
    }),
    generateAndSaveMedia: async (options) => {
      generatedOptions.push(options);
      events.push(["generated", options.photo.id]);
    },
    waitForSeconds: async () => {},
  });
  vm.runInContext(
    `${between(
      extensionSource,
      "function createIndividualDownloadActions(downloadActions) {",
      'const reelApiModuleName = "PolarisInstapi";',
    )}
     this.createIndividualActions = createIndividualDownloadActions;`,
    context,
  );

  const downloadingState = [];
  await context
    .createIndividualActions({
      setIsDownloading: (value) => downloadingState.push(value),
    })
    .directDownload("synthetic-post");

  assert.deepEqual(downloadingState, [true, false]);
  assert.deepEqual(
    generatedOptions.map((options) => [
      options.photo.id,
      options.index,
      options.filenameFormats,
      options.formatType,
      options.isDirect,
    ]),
    [
      ["one", 1, "-**file id**-", "image/webp", true],
      ["two", 2, "-**file id**-", "image/webp", true],
    ],
  );
  assert.deepEqual(
    events.filter((event) => event[0] === "generated"),
    [
      ["generated", "one"],
      ["generated", "two"],
    ],
  );
  assert.deepEqual(
    events.filter((event) => event[0] === "message"),
    [["message", "getUIMemoSettings"]],
  );
  assert.equal(events.at(-1)[0], "success");
});

test("bulk progress reflects fetched totals, configured limits, and scan completion", () => {
  const progress = createProgressReader({
    fetchingCountByPhotosCountValue: 5,
    fetchingCountType: 1,
    processed: 3,
    scanComplete: false,
    totalMediaFound: 12,
  })();

  assert.deepEqual(
    JSON.parse(JSON.stringify(progress)),
    {
      isKnownTotal: true,
      total: 5,
      processed: 3,
      percent: 60,
      scanComplete: false,
    },
  );
});

test("configured inter-page delay updates progress and full-speed bypasses the timer", async () => {
  const throttled = createRequestDelayControllerHarness({ requestDelay: 2 });
  await throttled.controller.requestDelay();
  assert.deepEqual(throttled.events, [
    ["delay-status", 2000],
    ["timer", 2000],
    ["delay-status", 0],
  ]);

  const fullSpeed = createRequestDelayControllerHarness({
    isFullSpeed: true,
    requestDelay: 2,
  });
  await fullSpeed.controller.requestDelay();
  assert.deepEqual(fullSpeed.events, []);
});

// Only synthetic response data reaches these adapters. No Instagram runtime or network.
function profileAdapter(request, details = async id => [media(id)], { relayModule, template = {} } = {}) {
  const context = vm.createContext({
    Error, console, h: "synthetic", st: () => Boolean(relayModule), at: () => relayModule,
    window: { location: { href: "https://example.test/" } },
    useInstagramGraphQLAdapter: () => ({ graphqlRequest: options => request(
      options.graphqlName.includes("Reels") ? "reels" : "posts",
      context.Ze(options.afterArgs({ after: "stale-template", showProductTagBadge: false, ...template }),
        options.graphqlName),
    ) }),
    normalizeInstagramMediaList: items => items, fetchInstagramMediaDetails: details,
    isUsableMediaRecord: item => Boolean(item?.id),
    isAuthenticationRestriction: error => error.status === 401,
    isHttp429Error: error => error.status === 429,
    isInstagramRateLimitError: error => error.status === 429,
    isGraphQLSchemaError: error => error.message.includes("1675012"),
    errorText: error => error.message,
    getUserFacingErrorMessage: message => message,
    __esuitSafeErrorMessage: error => error.message,
    __esuitErrorCategory: () => "synthetic",
    __esuitLogRequestFailure() {},
  });
  vm.runInContext([
    between(extensionSource, "function Ze(", "async function et("),
    between(extensionSource, "function profileFailure(", 'const savedApiModuleName = "PolarisInstapi"'),
    between(extensionSource, "function readProfileBothResume(", "function createInstagramCollectionQueryAdapter("),
    "var fetchProfilePostsPage = createProfilePostsQueryAdapter().downloadProfilePostsQuery;",
    "var fetchProfileReelsPage = createProfileReelsQueryAdapter().downloadProfileReelsQuery;",
    between(extensionSource, "async function fetchSingleProfilePage(", "async function fetchQueryForDownloadWholeAlbum("),
  ].join("\n"), context);
  return {
    both: query => context.fetchCombinedProfileTimeline(query, "synthetic", "123"),
    posts: query => context.fetchSingleProfilePage(context.fetchProfilePostsPage, "Posts",
      { ...query, extractData: { username: "synthetic", id: "123" } }),
    reels: query => context.fetchSingleProfilePage(context.fetchProfileReelsPage, "Reels",
      { ...query, extractData: { id: "123" } }),
    read: context.readProfileBothResume,
  };
}

function listing(source, ids, cursor = null) {
  const key = source === "posts" ? "xdt_api__v1__feed__user_timeline_graphql_connection" : "clips";
  return [{ data: { [key]: {
    page_info: { has_next_page: cursor !== null, end_cursor: cursor },
    edges: ids.map(id => ({ node: media(id) })),
  } } }];
}

test("Reels supplies the view-count variable on initial and subsequent listings without a Relay module", async () => {
  const calls = [];
  const adapter = profileAdapter((source, variables) => {
    calls.push(variables);
    return listing(source, [], calls.length === 1 ? "next" : null);
  });
  const first = await adapter.reels({});
  await adapter.reels({ nextParams: first.nextParams });
  await adapter.posts({});
  const flag = "__relay_internal__pv__PolarisFeaturesViewCountEnabledrelayprovider";
  assert.deepEqual(calls.map(vars => vars.after), [undefined, "next", undefined]);
  for (const vars of calls.slice(0, 2)) {
    assert.equal(vars[flag], true);
    assert.equal(vars.__relay_internal__pv__PolarisProductTagIndicatorEnabledrelayprovider, true);
    assert.equal(vars.__relay_internal__pv__PolarisShortDramaEnabledrelayprovider, true);
  }
  assert.equal(Object.hasOwn(calls[2], flag), false);
});

test("Reels fills incomplete Relay variables and respects explicit provider and template values", async () => {
  const flag = "__relay_internal__pv__PolarisFeaturesViewCountEnabledrelayprovider";
  for (const [providers, template, expected] of [
    [{}, {}, true],
    [{}, { [flag]: false }, false],
    [{ [flag]: { get: () => false } }, { [flag]: true }, false],
    [{ [flag]: { get: () => true } }, { [flag]: false }, true],
  ]) {
    let sent;
    const adapter = profileAdapter((source, variables) => {
      sent = variables;
      return listing(source, []);
    }, undefined, { relayModule: { params: { providedVariables: providers } }, template });
    await adapter.reels({});
    assert.equal(sent[flag], expected);
  }
});

test("Posts drop stale template cursors, advance pages and replay a plain cursor", async () => {
  const calls = [];
  const adapter = profileAdapter((source, variables) => {
    assert.equal(source, "posts");
    assert.equal(variables.username, "synthetic");
    calls.push(variables.after);
    if (!variables.after) return listing(source, ["p1"], "second");
    if (variables.after === "second") return listing(source, ["p2"], "third");
    return listing(source, ["p3"]);
  });
  const first = await adapter.posts({});
  assert.equal(first.needSavedCursor, "second");
  assert.equal(first.items[0].fullName, "synthetic");
  const second = await adapter.posts({ nextParams: first.nextParams });
  assert.equal(second.needSavedCursor, "third");
  const last = await adapter.posts({ resumeCursor: second.needSavedCursor });
  assert.equal(last.ifHaveMore, false);
  assert.equal(last.needSavedCursor, "third");
  assert.equal(last.items[0].id, "p3");
  assert.deepEqual(calls, [undefined, "second", "third"]);
});

test("Reels restart drains pending detail IDs before fetching another listing", async () => {
  const calls = [];
  function freshAdapter() {
    return profileAdapter((source, { after }) => {
      calls.push(["list", after]);
      return after === "legacy"
        ? listing(source, ["1", "2", "3", "4", "5", "6"], "next")
        : listing(source, []);
    }, async id => {
      calls.push(["detail", id]);
      return [media(id)];
    });
  }
  const first = freshAdapter();
  const page = await first.reels({ resumeCursor: "legacy" });
  const batch = await first.reels({ nextParams: page.nextParams });
  assert.deepEqual(Array.from(batch.items, item => item.id), ["1", "2", "3", "4", "5"]);
  assert.ok(batch.needSavedCursor.startsWith("esuit-profile-reels:"));
  calls.length = 0;
  const restarted = createPipelineHarness({ fetchQuery: freshAdapter().reels });
  await restarted.pipeline.startFetchAndDownload(null, batch.needSavedCursor);
  assert.deepEqual(calls, [["detail", "6"], ["list", "next"]]);
  assert.deepEqual(restarted.photos.map(item => item.id), ["6"]);
});

test("combined restart retains discovered IDs and retries only restricted or unrequested Reel details", async () => {
  const calls = [];
  function freshRun(restricted) {
    const adapter = profileAdapter(source => {
      calls.push(source);
      return listing(source, source === "posts" ? ["shared"] : ["shared", "2", "3", "4", "5", "6"]);
    }, async id => {
      calls.push(id);
      if (restricted && id === "2") throw Object.assign(Error("restricted"), { status: 429 });
      return [media(id)];
    });
    return createPipelineHarness({ fetchQuery: adapter.both });
  }
  const first = freshRun(true);
  await first.pipeline.startFetchAndDownload(null);
  assert.equal(first.pipeline.getPauseState().kind, "enumeration");
  assert.deepEqual(calls, ["posts", "reels", "shared", "2", "3", "4", "5"]);
  assert.deepEqual(first.photos.map(item => item.id), ["shared", "3", "4", "5"]);
  const checkpoint = first.resumeUpdates.at(-1);
  assert.ok(checkpoint.startsWith("esuit-profile-both:"));
  calls.length = 0;
  const restarted = freshRun(false);
  await restarted.pipeline.startFetchAndDownload(null, checkpoint);
  assert.deepEqual(calls, ["2", "6"]);
  assert.deepEqual(restarted.photos.map(item => item.id), ["2", "6"]);
  assert.equal(restarted.events.filter(([name]) => name === "resume-removed").length, 1);
});

test("combined restart suppresses a previously discovered post in a later Reel listing", async () => {
  const request = source => listing(source, source === "posts" ? ["shared"] : ["shared", "new"]);
  const first = await profileAdapter(request).both({});
  const restarted = createPipelineHarness({ fetchQuery: profileAdapter(source => {
    assert.equal(source, "reels");
    return request(source);
  }).both });
  await restarted.pipeline.startFetchAndDownload(null, first.needSavedCursor);
  assert.deepEqual(restarted.photos.map(item => item.id), ["new"]);
});

test("invalid prefixed checkpoints are removed before enumeration restarts", async () => {
  for (const cursor of ['esuit-profile-reels:{"needFetchInfoIds":[null]}',
    'esuit-profile-both:{"type":"profile-both","seen":[1]}', "esuit-profile-both:{"]) {
    const run = createPipelineHarness({ fetchQuery: async query => {
      assert.equal(query.resumeCursor, null);
      assert.equal(run.events.filter(([name]) => name === "resume-removed").length, 1);
      return { items: [], ifHaveMore: false };
    } });
    await run.pipeline.startFetchAndDownload(null, cursor);
    assert.equal(run.events.filter(([name]) => name === "resume-removed").length, 2);
  }
});

test("completed Posts followed by Reels 1675012 is incomplete and resumes only Reels", async () => {
  const calls = [];
  const adapter = profileAdapter((source, variables) => {
    calls.push(source);
    assert.equal(variables.after, undefined);
    if (source === "posts") return listing(source, ["post"]);
    assert.equal(variables.showProductTagBadge, false);
    if (calls.length === 2) throw Error("1675012 missing_required_variable_value");
    return listing(source, ["post", "reel"]);
  });
  const run = createPipelineHarness({ fetchQuery: adapter.both });
  await assert.rejects(run.pipeline.startFetchAndDownload(null),
    /Posts enumeration complete.*Reels incomplete.*initial listing.*1675012/);
  assert.deepEqual(calls, ["posts", "reels"]);
  assert.deepEqual(run.photos.map(item => item.id), ["post"]);
  assert.equal(run.events.some(([name]) => name === "resume-removed"), false);
  const checkpoint = run.resumeUpdates.at(-1);
  assert.equal(adapter.read(checkpoint).reelsDone, false);
  const page = await adapter.both({ resumeCursor: checkpoint });
  const details = await adapter.both({ nextParams: page.nextParams });
  assert.equal(details.ifHaveMore, false);
  assert.deepEqual(Array.from(details.items, item => item.id), ["reel"]);
  assert.deepEqual(calls, ["posts", "reels", "reels"]);
});

test("Posts transport failure retains exact page while independent Reels finish", async () => {
  const calls = [];
  const adapter = profileAdapter((source, { after }) => {
    calls.push([source, after]);
    if (after) throw Error("HTTP transport failure");
    return source === "posts" ? listing(source, ["p"], "real-page") : listing(source, ["r"]);
  });
  const run = createPipelineHarness({ fetchQuery: adapter.both });
  await assert.rejects(run.pipeline.startFetchAndDownload(null),
    /Reels enumeration complete.*Posts incomplete.*pagination.*HTTP/);
  assert.deepEqual(run.photos.map(item => item.id), ["p", "r"]);
  const saved = adapter.read(run.resumeUpdates.at(-1));
  assert.equal(saved.postsDone, false);
  assert.equal(saved.postsNextParams.endCursor, "real-page");
  assert.equal(saved.reelsDone, true);
  assert.deepEqual(calls, [["posts", undefined], ["posts", "real-page"], ["reels", undefined]]);
});

test("Reel detail failures retain siblings, report IDs and avoid a post-completion query", async () => {
  let requests = 0;
  const adapter = profileAdapter(source => {
    requests++;
    return listing(source, ["ok", "missing", "other"]);
  }, async id => {
    if (id === "missing") throw Error("HTTP 404");
    return [media(id)];
  });
  const run = createPipelineHarness({ fetchQuery: adapter.reels });
  await run.pipeline.startFetchAndDownload(null);
  assert.deepEqual(run.photos.map(item => item.id), ["ok", "other"]);
  assert.equal(run.pipeline.getSkipped()[0].postId, "missing");
  const end = await adapter.reels({ resumeCursor: run.resumeUpdates.at(-1) });
  assert.equal(end.ifHaveMore, false);
  assert.equal(requests, 1);
});

test("Reels pagination rejection and stalled cursors retain the requested page", async () => {
  for (const failure of ["schema", "stalled"]) {
    const adapter = profileAdapter((source, { after }) => {
      if (source === "posts") return listing(source, []);
      if (after && failure === "schema") throw Error("1675012 missing_required_variable_value");
      return listing(source, [], "previous");
    });
    const run = createPipelineHarness({ fetchQuery: adapter.both });
    await assert.rejects(run.pipeline.startFetchAndDownload(null), /Reels incomplete.*pagination/);
    assert.equal(adapter.read(run.resumeUpdates.at(-1)).reelsNextParams.endCursor, "previous");
  }
});

test("restricted combined requests pause on the same source and page", async () => {
  for (const status of [401, 429]) {
    let restricted = true;
    const adapter = profileAdapter((source, { after }) => {
      if (source === "posts") return listing(source, []);
      if (!after) return listing(source, [], "retry-here");
      if (restricted) throw Object.assign(Error("restricted"), { status });
      return listing(source, []);
    });
    const run = createPipelineHarness({ fetchQuery: adapter.both });
    await run.pipeline.startFetchAndDownload(null);
    assert.equal(run.pipeline.getPauseState().nextParams.reelsNextParams.endCursor, "retry-here");
    restricted = false;
    await run.pipeline.resumePaused();
    assert.equal(run.pipeline.getPauseState(), null);
  }
});

test("standalone Reels schema failure is an enumeration failure with no skipped media", async () => {
  const adapter = profileAdapter(() => [{ errors: [{ code: 1675012, message: "missing_required_variable_value" }] }]);
  await assert.rejects(adapter.reels({}), error =>
    /Reels incomplete.*initial listing.*1675012/.test(error.collectionFailure));
});

test("unknown Posts page is incomplete even if Reels returns an empty terminal page", async () => {
  const adapter = profileAdapter(source => source === "posts" ? [{ data: {} }] : listing(source, []));
  const run = createPipelineHarness({ fetchQuery: adapter.both });
  await assert.rejects(run.pipeline.startFetchAndDownload(null), /Posts incomplete.*Missing profile Posts connection/);
  const saved = adapter.read(run.resumeUpdates.at(-1));
  assert.equal(saved.postsDone, false);
  assert.equal(saved.postsNextParams, undefined);
  assert.equal(saved.reelsDone, true);
  assert.equal(run.pipeline.getSkipped().length, 0);
});

test("restricted Reel details keep the exact failed ID and unrequested tail", async () => {
  let paused = false;
  const calls = [];
  const adapter = profileAdapter(source => listing(source, ["1","2","3","4","5","6"]), async id => {
    calls.push(id);
    if (id === "2" && !paused) {
      paused = true;
      throw Object.assign(Error("HTTP 429"), { status: 429 });
    }
    return [media(id)];
  });
  const run = createPipelineHarness({ fetchQuery: adapter.reels });
  await run.pipeline.startFetchAndDownload(null);
  assert.deepEqual(Array.from(run.pipeline.getPauseState().nextParams.needFetchInfoIds), ["2","6"]);
  assert.deepEqual(calls, ["1","2","3","4","5"]);
  assert.equal(run.pipeline.getSkipped().length, 0);
  await run.pipeline.resumePaused();
  assert.deepEqual(calls, ["1","2","3","4","5","2","6"]);
  assert.equal(run.photos.length, 6);
});
