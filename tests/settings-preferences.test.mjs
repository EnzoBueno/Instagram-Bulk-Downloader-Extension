import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const extensionSource = readFileSync(
  fileURLToPath(new URL("../injects/index.js", import.meta.url)),
  "utf8",
);
const backgroundSource = readFileSync(
  fileURLToPath(new URL("../assets/index.ts-qnr4TIc5.js", import.meta.url)),
  "utf8",
);

function between(source, start, end) {
  const startIndex = source.indexOf(start);
  assert.notEqual(startIndex, -1, `Missing source marker: ${start}`);
  const endIndex = source.indexOf(end, startIndex + start.length);
  assert.notEqual(endIndex, -1, `Missing source marker: ${end}`);
  return source.slice(startIndex, endIndex);
}

function extractObjectLiteral(source, assignment) {
  const assignmentIndex = source.indexOf(assignment);
  assert.notEqual(assignmentIndex, -1, `Missing settings object: ${assignment}`);
  const objectStart = source.indexOf("{", assignmentIndex);
  const objectEnd = source.indexOf("};", objectStart);
  assert.notEqual(objectEnd, -1, `Missing end of settings object: ${assignment}`);
  return source.slice(objectStart, objectEnd + 1);
}

function extractPresets(source) {
  const assignment = "filenameTemplatePresets = [";
  const assignmentIndex = source.indexOf(assignment);
  assert.notEqual(assignmentIndex, -1);
  const arrayStart = source.indexOf("[", assignmentIndex);
  const arrayEnd = source.indexOf("],", arrayStart);
  assert.notEqual(arrayEnd, -1);
  const context = vm.createContext({});
  vm.runInContext(
    `this.presets = ${source.slice(arrayStart, arrayEnd + 1)}`,
    context,
  );
  return JSON.parse(JSON.stringify(context.presets));
}

function extractDefaults(source, assignment, constants) {
  const context = vm.createContext(constants);
  vm.runInContext(
    `this.defaults = ${extractObjectLiteral(source, assignment)}`,
    context,
  );
  return JSON.parse(JSON.stringify(context.defaults));
}

const appPresets = extractPresets(extensionSource);
const backgroundPresets = extractPresets(backgroundSource);
const appDefaults = extractDefaults(
  extensionSource,
  "defaultDownloadSettings = {",
  {
    filenameTemplatePresets: appPresets,
    DownloadType: { BOTH: "both" },
    ImageFormatType: { ORIGINAL: "none" },
    FetchingCountType: { ALL: 0 },
  },
);
const backgroundDefaults = extractDefaults(
  backgroundSource,
  "defaultDownloadSettings = {",
  {
    filenameTemplatePresets: backgroundPresets,
    DownloadType: { BOTH: "both" },
    ImageFormatType: { ORIGINAL: "none" },
    FetchingCountType: { ALL: 0 },
  },
);

function createMemoSettingsBridge(defaultMemoConfig, events = []) {
  const handlers = new Map();
  const storage = {};
  const context = vm.createContext({
    M(action, handler) {
      handlers.set(action, handler);
    },
    w: async () => ({}),
    chrome: {
      storage: {
        local: {
          async set(values) {
            events.push("storage-set");
            Object.assign(storage, JSON.parse(JSON.stringify(values)));
          },
          async get(keys) {
            const requestedKeys = Array.isArray(keys) ? keys : [keys];
            return Object.fromEntries(
              requestedKeys
                .filter((key) => key in storage)
                .map((key) => [key, storage[key]]),
            );
          },
        },
      },
    },
  });
  vm.runInContext(
    `${between(
      backgroundSource,
      "function registerUIMemoSettingsHandlers(settingsOptions) {",
      "let je = !1;",
    )}
     this.registerSettingsHandlers = registerUIMemoSettingsHandlers;`,
    context,
  );
  context.registerSettingsHandlers({
    cacheId: "app-3.0.0",
    defaultMemoConfig,
  });
  return { handlers, storage };
}

function createApplicationHarness(handlers, events = []) {
  const contextValues = new Map();
  const stateByComponent = new Map();
  const pendingMessages = [];
  const uiContext = {};
  const settingsContext = { Provider: "settings-provider" };
  const appContext = {};
  const downloadContext = {};
  const historyContext = {};
  let activeComponent = "settings";
  let hookCursor = 0;
  let settingsEffectRan = false;

  contextValues.set(uiContext, {
    modalApi: { confirm() {} },
    messageApi: {
      success() {},
      info() {},
      warning() {},
      error() {},
    },
  });

  const window = {
    synthetic_project: {
      filenameRule: {
        needUpgrade: false,
        _: { memoKey: "filenameFormats" },
      },
      imageFormats: { needUpgrade: false, _: { memoKey: "formatType" } },
      mergingVideo: {
        needUpgrade: false,
        _: { memoKey: "isMergingVideo" },
      },
      skipDownloadedFiles: {
        needUpgrade: false,
        _: { memoKey: "isSkipDownloadedFile" },
      },
    },
  };
  const context = vm.createContext({
    console,
    Promise,
    setTimeout,
    URL,
    window,
    h: "synthetic-project",
    L: uiContext,
    DownloadSettingsContext: settingsContext,
    DownloadDialogContext: appContext,
    DownloadLifecycleContext: downloadContext,
    DownloadHistoryContext: historyContext,
    defaultDownloadSettings: appDefaults,
    FetchingCountType: {
      ALL: 0,
      BY_PHOTOS_COUNT: 1,
      BY_DAYS_COUNT: 2,
      BY_DATE_RANGE: 3,
    },
    SettingsFeatureKey: {
      IMAGE_FORMATS: "imageFormats",
      FILENAME_RULE: "filenameRule",
      MERGING_VIDEO: "mergingVideo",
      SKIP_DOWNLOADED_FILES: "skipDownloadedFiles",
    },
    DownloadType: {
      BOTH: "both",
      IMAGES_ONLY: "ImagesOnly",
      AUDIO_ONLY: "AudioOnly",
    },
    ImageFormatType: { ORIGINAL: "none" },
    BulkDownloadStep: {
      OPTIONS: 0,
      SELECTING: 1,
      DOWNLOADING: 2,
      DONE: 3,
    },
    DownloadDialogView: { DOWNLOAD_ALBUM: "download-album" },
    filenameFields: [],
    normalizeFilenameRule: (value) => String(value).trim(),
    t: {
      useContext(contextRef) {
        return contextValues.get(contextRef);
      },
      useState(initialValue) {
        let componentState = stateByComponent.get(activeComponent);
        if (!componentState) {
          componentState = [];
          stateByComponent.set(activeComponent, componentState);
        }
        const stateIndex = hookCursor++;
        if (!(stateIndex in componentState))
          componentState[stateIndex] = initialValue;
        return [
          componentState[stateIndex],
          (value) => {
            componentState[stateIndex] =
              typeof value === "function"
                ? value(componentState[stateIndex])
                : value;
          },
        ];
      },
      useCallback(callback) {
        return callback;
      },
      useEffect(callback) {
        if (activeComponent === "settings" && !settingsEffectRan) {
          settingsEffectRan = true;
          callback();
        }
      },
    },
    r: {
      jsx: (type, props) => ({ type, props }),
      jsxs: (type, props) => ({ type, props }),
      Fragment: "fragment",
    },
    n: {
      Space: "space",
      Button: "button",
    },
    pe: () => ({
      send(action, ...args) {
        events.push(action);
        const handler = handlers.get(action);
        if (!handler) throw new Error(`Unexpected message: ${action}`);
        const result = handler(...args);
        if (result && typeof result.then === "function")
          pendingMessages.push(result);
        return result;
      },
    }),
    messageInstance: null,
    normalize: (value) => value,
    createCollectionDownloadPipeline: () => ({
      startFetchAndDownload() {
        events.push("bulk-start");
        return Promise.resolve();
      },
      resumePaused: () => Promise.resolve(),
      getPauseState: () => null,
      resetSkipped() {},
      getSkipped: () => [],
    }),
    Ur: "dialog",
    DownloadSettingsPanel: "settings-controls",
    br: "bulk-primary",
    ResumeDownloadControl: "bulk-secondary",
    BulkDownloadProgress: "progress",
    DownloadEmptyState: "empty",
    DownloadSuccessSummary: "overlay",
    DownloadDirectoryPickerButton: "bulk-primary",
    Oe() {},
    waitForSeconds: async () => {},
    fetchInstagramMediaDetails: async () => [],
    generateAndSaveMedia: async () => {},
  });

  vm.runInContext(
    `${between(
       extensionSource,
       "function createSettingsFeatureAccess(settingsOptions) {",
       "const DownloadSettingsContext =",
     )}
     ${between(
       extensionSource,
       "function DownloadSettingsProvider(providerProps) {",
       "const { RangePicker: qn } = n.DatePicker,",
     )}
     ${between(extensionSource, "function createBulkMediaDownloader() {", "async function generateAndSaveMedia(options) {")}
     ${between(extensionSource, "function BulkDownloadDialog() {", "function DownloadOptionsDialog() {")}
     ${between(extensionSource, "function createIndividualDownloadActions(downloadActions) {", 'const reelApiModuleName = "PolarisInstapi";')}
     this.settingsProvider = DownloadSettingsProvider;
     this.bulkDownload = createBulkMediaDownloader;
     this.bulkStartDialog = BulkDownloadDialog;
     this.individualDownload = createIndividualDownloadActions;`,
    context,
  );

  async function flushMessages() {
    while (pendingMessages.length) {
      await Promise.all(pendingMessages.splice(0));
      await Promise.resolve();
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  function renderSettingsProvider() {
    activeComponent = "settings";
    hookCursor = 0;
    return context.settingsProvider({ children: null }).props.value;
  }

  function renderBulkStartDialog() {
    activeComponent = "bulk";
    hookCursor = 0;
    return context.bulkStartDialog();
  }

  return {
    context,
    contextValues,
    refs: {
      uiContext,
      settingsContext,
      appContext,
      downloadContext,
      historyContext,
    },
    renderSettingsProvider,
    renderBulkStartDialog,
    flushMessages,
  };
}

function findNode(node, predicate) {
  if (!node || typeof node !== "object") return null;
  if (predicate(node)) return node;
  const props = node.props;
  if (!props) return null;
  for (const value of Object.values(props)) {
    if (Array.isArray(value)) {
      for (const child of value) {
        const found = findNode(child, predicate);
        if (found) return found;
      }
    } else {
      const found = findNode(value, predicate);
      if (found) return found;
    }
  }
  return null;
}

test("app and background defaults match the established settings contract", () => {
  const expectedDefaults = {
    isFullSpeed: false,
    isSkipDownloadedFile: false,
    isDownloadVideoThumbnail: false,
    isGenFolder: false,
    isSplitFolder: false,
    downloadType: "both",
    formatType: "none",
    filenameFormats: "-**original name**-",
    requestDelay: 0,
    fetchingCountType: 0,
    fetchingCountByPhotosCountValue: 10,
    fetchingCountByPhotosDaysValue: 3,
    fetchingDateRangeFrom: null,
    fetchingDateRangeTo: null,
    isMergingVideo: false,
    concurrentDownloads: 1,
  };

  assert.deepEqual(appDefaults, expectedDefaults);
  assert.deepEqual(backgroundDefaults, expectedDefaults);
});

test("background settings retrieval merges defaults and preserves stored unknown fields", async () => {
  const bridge = createMemoSettingsBridge(backgroundDefaults);
  const getSettings = bridge.handlers.get("getUIMemoSettings");

  assert.deepEqual(
    JSON.parse(JSON.stringify(await getSettings())),
    backgroundDefaults,
  );

  bridge.storage["app-3.0.0"] = {
    requestDelay: 2,
    filenameFormats: "-**file id**-",
    futureSetting: "preserved-on-read",
  };
  assert.deepEqual(
    JSON.parse(JSON.stringify(await getSettings())),
    {
      ...backgroundDefaults,
      requestDelay: 2,
      filenameFormats: "-**file id**-",
      futureSetting: "preserved-on-read",
    },
  );
});

test("settings provider initializes defaults when storage has no saved settings", async () => {
  const bridge = createMemoSettingsBridge(backgroundDefaults);
  const harness = createApplicationHarness(bridge.handlers);

  harness.renderSettingsProvider();
  await harness.flushMessages();
  const settings = harness.renderSettingsProvider();

  assert.deepEqual(
    Object.fromEntries(
      Object.keys(appDefaults).map((key) => [key, settings[key]]),
    ),
    appDefaults,
  );
});

test("settings provider restores defaults missing from a partial saved object", async () => {
  const bridge = createMemoSettingsBridge(backgroundDefaults);
  bridge.storage["app-3.0.0"] = {
    isGenFolder: true,
    fetchingCountType: 3,
    unknownFutureSetting: "ignored-by-provider",
  };
  const harness = createApplicationHarness(bridge.handlers);

  harness.renderSettingsProvider();
  await harness.flushMessages();
  const settings = harness.renderSettingsProvider();

  assert.deepEqual(
    Object.fromEntries(
      Object.keys(appDefaults).map((key) => [key, settings[key]]),
    ),
    {
      ...appDefaults,
      isGenFolder: true,
      fetchingCountType: 3,
    },
  );
  assert.equal("unknownFutureSetting" in settings, false);
});

test("settings edits persist through bulk start and remain available to both download paths", async () => {
  const events = [];
  const bridge = createMemoSettingsBridge(backgroundDefaults, events);
  const savedSettings = {
    ...backgroundDefaults,
    isFullSpeed: true,
    isSkipDownloadedFile: true,
    isDownloadVideoThumbnail: true,
    isGenFolder: true,
    isSplitFolder: true,
    downloadType: "ImagesOnly",
    formatType: "image/png",
    filenameFormats: "-**file id**-",
    requestDelay: 4,
    fetchingCountType: 2,
    fetchingCountByPhotosCountValue: 27,
    fetchingCountByPhotosDaysValue: 9,
    fetchingDateRangeFrom: 1_700_000_000,
    fetchingDateRangeTo: 1_700_100_000,
    isMergingVideo: true,
    concurrentDownloads: 3,
    futureSetting: "not-part-of-the-provider",
  };
  await bridge.handlers.get("setUIMemoSettings")(savedSettings);

  const harness = createApplicationHarness(bridge.handlers, events);
  let settings = harness.renderSettingsProvider();
  await harness.flushMessages();
  settings = harness.renderSettingsProvider();

  assert.equal(settings.requestDelay, 4);
  assert.equal(settings.filenameFormats, "-**file id**-");
  assert.equal(settings.fetchingCountType, 2);
  assert.equal(settings.fetchingDateRangeFrom, 1_700_000_000);
  assert.equal(settings.concurrentDownloads, 3);

  settings.setRequestDelay(7);
  settings = harness.renderSettingsProvider();
  assert.equal(settings.requestDelay, 7);
  settings.saveMemoSettings();
  await harness.flushMessages();

  const persistedSettings = bridge.storage["app-3.0.0"];
  assert.deepEqual(
    Object.fromEntries(
      Object.keys(backgroundDefaults).map((key) => [
        key,
        persistedSettings[key],
      ]),
    ),
    Object.fromEntries(
      Object.keys(backgroundDefaults).map((key) => [
        key,
        key === "requestDelay" ? 7 : savedSettings[key],
      ]),
    ),
  );
  assert.equal("futureSetting" in persistedSettings, false);

  const bulkEvents = [];
  harness.context.createCollectionDownloadPipeline = () => ({
    startFetchAndDownload() {
      bulkEvents.push("download-start");
      return Promise.resolve();
    },
    resumePaused: () => Promise.resolve(),
    getPauseState: () => null,
    resetSkipped() {},
    getSkipped: () => [],
  });
  const refs = harness.refs;
  harness.contextValues.set(refs.settingsContext, settings);
  harness.contextValues.set(refs.appContext, {
    setOpen() {},
    view: "options",
  });
  harness.contextValues.set(refs.downloadContext, {
    step: 0,
    isStopManually: { current: false },
    setStep() {},
    downloadCountRef: { current: 0 },
    photosArrRef: { current: [] },
    resetStatus() {},
  });
  const dialog = harness.renderBulkStartDialog();
  const startButton = findNode(
    dialog,
    (node) => node.type === "bulk-primary",
  );
  assert.ok(startButton);
  startButton.props.onClick();
  await harness.flushMessages();
  assert.deepEqual(
    events.filter(
      (event) => event === "setUIMemoSettings" || event === "storage-set",
    ).slice(-2),
    ["setUIMemoSettings", "storage-set"],
  );
  assert.deepEqual(bulkEvents, ["download-start"]);

  const individualOptions = [];
  harness.context.fetchInstagramMediaDetails = async () => [
    { id: "synthetic-media", uri: "https://cdn.example.test/photo.jpg" },
  ];
  harness.context.generateAndSaveMedia = async (options) => {
    individualOptions.push(options);
  };
  await harness.context.individualDownload({
    setIsDownloading() {},
  }).directDownload("synthetic-post");
  assert.equal(individualOptions[0].filenameFormats, "-**file id**-");
  assert.equal(individualOptions[0].formatType, "image/png");
  assert.equal(individualOptions[0].isGenFolder, true);
  assert.equal(individualOptions[0].isSplitFolder, true);
  assert.equal(individualOptions[0].isDownloadVideoThumbnail, true);
  assert.equal(individualOptions[0].isMergingVideo, true);

  const bulkOptions = [];
  harness.context.generateAndSaveMedia = async (options) => {
    bulkOptions.push(options);
  };
  harness.context.ce = async () => {};
  harness.contextValues.set(refs.downloadContext, {
    downloadCountRef: { current: 0 },
    setPhotoStatus() {},
    resumeDownloadPayload: { current: { lastIndex: 5 } },
    increaseProcessedCount() {},
  });
  harness.contextValues.set(refs.historyContext, {
    isFileIdDownloaded: () => false,
    appendDownloadedFile() {},
  });
  harness.contextValues.set(refs.appContext, { folderName: "synthetic-folder" });
  await harness.context.bulkDownload().download({
    id: "synthetic-media",
    isVideo: false,
    carouselIndex: 2,
  });
  assert.equal(bulkOptions[0].index, 6);
  assert.equal(bulkOptions[0].filenameFormats, "-**file id**-");
  assert.equal(bulkOptions[0].formatType, "image/png");
  assert.equal(bulkOptions[0].isGenFolder, true);
  assert.equal(bulkOptions[0].isSplitFolder, true);
  assert.equal(bulkOptions[0].isDownloadVideoThumbnail, true);
  assert.equal(bulkOptions[0].isMergingVideo, true);
  assert.equal(bulkOptions[0].isAudioOnly, false);
  assert.deepEqual(
    JSON.parse(JSON.stringify(bridge.storage["app-3.0.0"])),
    persistedSettings,
  );
});
