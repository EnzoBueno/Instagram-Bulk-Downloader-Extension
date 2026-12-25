import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const extensionPath = fileURLToPath(
  new URL("../injects/index.js", import.meta.url),
);
const backgroundPath = fileURLToPath(
  new URL("../assets/index.ts-qnr4TIc5.js", import.meta.url),
);
const extensionSource = readFileSync(extensionPath, "utf8");
const backgroundSource = readFileSync(backgroundPath, "utf8");

function between(source, start, end) {
  const startIndex = source.indexOf(start);
  assert.notEqual(startIndex, -1, `Missing source marker: ${start}`);
  const endIndex = source.indexOf(end, startIndex + start.length);
  assert.notEqual(endIndex, -1, `Missing source marker: ${end}`);
  return source.slice(startIndex, endIndex);
}

function extractFilenameCode() {
  const fieldsStart = extensionSource.indexOf("const filenameFields = [");
  assert.notEqual(fieldsStart, -1);
  const presetsStart = extensionSource.indexOf(
    "filenameTemplatePresets = [",
    fieldsStart,
  );
  assert.notEqual(presetsStart, -1);
  const configEnd = extensionSource.indexOf(
    "defaultDownloadSettings = {",
    presetsStart,
  );
  assert.notEqual(configEnd, -1);

  const fields = extensionSource
    .slice(fieldsStart, presetsStart)
    .replace(/,\s*$/, ";");
  const presets = `const ${extensionSource
    .slice(presetsStart, configEnd)
    .replace(/,\s*$/, ";")}`;

  return [
    'const filenameTagPrefix = "-**", filenameTagSuffix = "**-";',
    between(
      extensionSource,
      "function getFileExtensionFromUrl(url) {",
      "function G() {",
    ),
    between(
      extensionSource,
      "function getBasenameFromUrl(url) {",
      "function padNumberWithLeadingZeroes(",
    ),
    between(
      extensionSource,
      "function padNumberWithLeadingZeroes(",
      "function waitForSeconds(seconds) {",
    ),
    between(
      extensionSource,
      "function waitForSeconds(seconds) {",
      "function removeFileExtension(filename) {",
    ),
    between(
      extensionSource,
      "function removeFileExtension(filename) {",
      "const DownloadLifecycleContext = t.createContext(null);",
    ),
    between(
      extensionSource,
      "let disallowedFilenameUnicodeRegex =",
      "!(function () {",
    ),
    between(
      extensionSource,
      "function identityFieldTransformer(data, fieldName) {",
      "function _n(",
    ),
    `${fields};`,
    presets,
    "const DownloadDialogContext = t.createContext(null), DownloadLifecycleContext = t.createContext(null), DownloadSettingsContext = t.createContext(null), DownloadHistoryContext = t.createContext(null), L = t.createContext(null);",
    between(
      extensionSource,
      "function createBulkMediaDownloader() {",
      "async function generateAndSaveMedia(options) {",
    ),
    between(
      extensionSource,
      "async function generateAndSaveMedia(options) {",
      "function consumeMergingVideoFreeTry() {",
    ),
    between(
      extensionSource,
      'const selectedDirectoryHandleWindowKey = "photodownloderdirhandler",',
      "function useDirectoryPicker() {",
    ),
    between(
      extensionSource,
      "function getSelectedDownloadDirectoryHandle() {",
      "function resetDirectoryHandleCache() {",
    ),
    between(
      extensionSource,
      "function createIndividualDownloadActions(downloadActions) {",
      'const reelApiModuleName = "PolarisInstapi";',
    ),
    between(
      extensionSource,
      "function DownloadSettingsProvider(providerProps) {",
      "const { RangePicker: qn } = n.DatePicker,",
    ),
  ].join("\n");
}

function createMemoSettingsBridge(defaultMemoConfig) {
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
            Object.assign(storage, values);
          },
          async get(keys) {
            return Object.fromEntries(
              keys.filter((key) => key in storage).map((key) => [key, storage[key]]),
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
     this.registerMemoSettings = registerUIMemoSettingsHandlers;`,
    context,
  );
  context.registerMemoSettings({
    cacheId: "synthetic-filename-settings",
    defaultMemoConfig,
  });

  return { handlers, storage };
}

function formatLocalTimestamp(timestamp, pattern) {
  const date = new Date(Number(timestamp) * 1000);
  if (Number.isNaN(date.getTime())) return "Invalid Date";

  const values = {
    YYYY: String(date.getFullYear()),
    MM: String(date.getMonth() + 1).padStart(2, "0"),
    DD: String(date.getDate()).padStart(2, "0"),
    HH: String(date.getHours()).padStart(2, "0"),
    mm: String(date.getMinutes()).padStart(2, "0"),
    ss: String(date.getSeconds()).padStart(2, "0"),
  };

  return pattern.replace(/YYYY|MM|DD|HH|mm|ss/g, (token) => values[token]);
}

function createDirectoryHandle(path = [], writes = [], folders = []) {
  return {
    async getDirectoryHandle(name) {
      folders.push([...path, name]);
      return createDirectoryHandle([...path, name], writes, folders);
    },
    async getFileHandle(name) {
      return {
        async createWritable() {
          return {
            async write() {},
            async close() {
              writes.push({ path, name });
            },
          };
        },
      };
    },
  };
}

function createHarness({ href = "https://www.instagram.com/p/example/" } = {}) {
  const writes = [];
  const folders = [];
  const contextValues = new Map();
  const contextNames = ["app", "download", "settings", "history", "messages"];
  const hookStates = [];
  let contextIndex = 0;
  let hookCursor = 0;
  const root = createDirectoryHandle([], writes, folders);
  const window = {
    downloadedFilenameCountMap: {},
    location: { href },
    photodownloderdirhandler: root,
    photodownloderdirhandlersub: {},
  };
  const context = vm.createContext({
    URL,
    Blob,
    console,
    setTimeout,
    window,
    t: {
      createContext: () => ({ contextName: contextNames[contextIndex++] }),
      useContext: (contextRef) => contextValues.get(contextRef.contextName),
      useState(initialValue) {
        const stateIndex = hookCursor++;
        if (!(stateIndex in hookStates)) hookStates[stateIndex] = initialValue;
        return [
          hookStates[stateIndex],
          (value) => {
            hookStates[stateIndex] =
              typeof value === "function" ? value(hookStates[stateIndex]) : value;
          },
        ];
      },
      useCallback: (callback) => callback,
    },
    s: {
      unix(timestamp) {
        return {
          format(pattern) {
            return formatLocalTimestamp(timestamp, pattern);
          },
        };
      },
    },
    ImageFormatType: {
      ORIGINAL: "none",
      PNG: "image/png",
      JPG: "image/jpeg",
      WEBP: "image/webp",
    },
    DownloadType: {
      BOTH: "both",
      IMAGES_ONLY: "ImagesOnly",
      AUDIO_ONLY: "AudioOnly",
    },
    SettingsFeatureKey: {
      FILENAME_RULE: "filenameRule",
      IMAGE_FORMATS: "imageFormats",
      MERGING_VIDEO: "mergingVideo",
    },
    r: {
      jsx: (type, props) => ({ type, props }),
    },
    W: () => "png",
    pe: () => ({ send: async () => {} }),
    __esuitFetch: async (uri) => ({
      async blob() {
        return new Blob([`synthetic:${uri}`]);
      },
    }),
  });

  vm.runInContext(
    `${extractFilenameCode()}
     this.filenameApi = {
       fields: filenameFields,
       presets: filenameTemplatePresets,
       cleanFilename: sanitizeFilename,
       cleanFolderName: sanitizeFolderName,
       extensionFromUri: getFileExtensionFromUrl,
       basenameFromUri: getBasenameFromUrl,
       padIndex: padNumberWithLeadingZeroes,
       removeExtension: removeFileExtension,
       resetDuplicateNames: resetDuplicateFilenameCounts,
       normalizeRule: normalizeFilenameRule,
       renderTemplate: renderFilenameTemplate,
       download: generateAndSaveMedia,
       saveFile: saveMediaBlob,
       getFolderPath: resolveMediaFolderSegments,
       getCategoryFolders: getInstagramCollectionFolderSegments
     };
     this.filenameCallers = {
       individual: createIndividualDownloadActions,
       bulk: createBulkMediaDownloader,
       settingsProvider: DownloadSettingsProvider,
       contexts: {
         app: DownloadDialogContext.contextName,
         download: DownloadLifecycleContext.contextName,
         settings: DownloadSettingsContext.contextName,
         history: DownloadHistoryContext.contextName,
         messages: L.contextName
       }
     };`,
    context,
  );

  return {
    api: context.filenameApi,
    window,
    writes,
    folders,
    context,
    contextValues,
    callers: context.filenameCallers,
    renderSettingsProvider(props = {}) {
      hookCursor = 0;
      return context.filenameCallers.settingsProvider(props);
    },
  };
}

function samplePhoto(overrides = {}) {
  return {
    id: "media-123",
    uri: "https://cdn.example.test/media/photo.one.jpg?size=large",
    thumbnail: "https://cdn.example.test/media/thumbnail.jpg",
    authorName: "sample_user",
    fullName: "Sample User",
    code: "short-code",
    createdAt: 1695526699,
    carouselIndex: 1,
    isVideo: false,
    ...overrides,
  };
}

async function saveSynthetic(harness, photo, overrides = {}) {
  await harness.api.download({
    index: 1,
    filenameFormats: "-**original name**-_-**index**-",
    photo,
    formatType: "none",
    isGenFolder: false,
    isSplitFolder: false,
    isDirect: false,
    isDownloadVideoThumbnail: false,
    isAudioOnly: false,
    isMergingVideo: false,
    ...overrides,
  });
  return harness.writes.at(-1);
}

test("supports the current filename placeholders and local timestamps", () => {
  const harness = createHarness();
  const data = {
    id: "media-123",
    index: 8,
    carouselIndex: 3,
    createdAt: 1695526699,
    uri: "https://cdn.example.test/path/original.name.jpg?size=large",
    authorName: "sample_user",
    fullName: "Sample User",
    code: "short-code",
    audioTitle: "audio-title",
  };
  const expected = {
    "user display name": "Sample User",
    index: "8",
    date: formatLocalTimestamp(data.createdAt, "YYYY_MM_DD__HH_mm_ss"),
    time: formatLocalTimestamp(data.createdAt, "HH_mm_ss"),
    timestamp: String(data.createdAt),
    "short code": "short-code",
    "file id": "media-123",
    "username code": "sample_user",
    "original name": "original.name",
    "0index": "08",
    "00index": "008",
    "000index": "0008",
    "date us": formatLocalTimestamp(data.createdAt, "MMDDYYYY"),
    years: formatLocalTimestamp(data.createdAt, "YYYY"),
    months: formatLocalTimestamp(data.createdAt, "MM"),
    days: formatLocalTimestamp(data.createdAt, "DD"),
    hours: formatLocalTimestamp(data.createdAt, "HH"),
    minutes: formatLocalTimestamp(data.createdAt, "mm"),
    seconds: formatLocalTimestamp(data.createdAt, "ss"),
    "audio title": "audio-title",
    "file no": "3",
  };

  for (const [field, value] of Object.entries(expected)) {
    assert.equal(
      harness.api.renderTemplate({
        rule: `-**${field}**-`,
        fields: harness.api.fields,
        data,
      }),
      value,
      `placeholder: ${field}`,
    );
  }
});

test("supports custom templates, extension suffixes, and literal text", () => {
  const harness = createHarness();
  assert.equal(
    harness.api.renderTemplate({
      rule: "archive_-**user display name**-_-**0index**-",
      fields: harness.api.fields,
      data: { fullName: "A Creator", authorName: "creator", index: 4 },
      ext: ".webp",
    }),
    "archive_A Creator_04.webp",
  );
  assert.equal(
    harness.api.normalizeRule("  custom\n-**index**-\t"),
    "custom-**index**-",
  );
});

test("keeps the username, date, and file-number preset in both bundles", () => {
  const expectedPreset = "-**username code**-_-**date**-_-**file no**-";
  const harness = createHarness();
  const presetsStart = backgroundSource.indexOf(
    "filenameTemplatePresets = [",
  );
  const presetsEnd = backgroundSource.indexOf(
    "defaultDownloadSettings = {",
    presetsStart,
  );
  assert.notEqual(presetsStart, -1);
  assert.notEqual(presetsEnd, -1);
  const backgroundPresets = [
    ...backgroundSource
      .slice(presetsStart, presetsEnd)
      .matchAll(/"([^"]+)"/g),
  ].map((match) => match[1]);

  assert.equal(harness.api.presets.at(-1), expectedPreset);
  assert.deepEqual([...backgroundPresets], [...harness.api.presets]);
  assert.equal(
    harness.api.renderTemplate({
      rule: expectedPreset,
      fields: harness.api.fields,
      data: {
        authorName: "sample_user",
        createdAt: 1695526699,
        carouselIndex: 3,
      },
    }),
    `sample_user_${formatLocalTimestamp(1695526699, "YYYY_MM_DD__HH_mm_ss")}_3`,
  );
});

test("preserves missing metadata behavior and sanitizes filesystem characters", () => {
  const harness = createHarness();
  assert.equal(
    harness.api.renderTemplate({
      rule: "-**timestamp**--**date**-",
      fields: harness.api.fields,
      data: { uri: "https://cdn.example.test/missing.jpg" },
    }),
    "undefinedInvalid Date",
  );

  const output = harness.api.cleanFilename('  ..A:/B?C*D|E<"F>~  ');
  assert.equal(output, "ABCDEF");
  assert.equal(harness.api.cleanFilename("CON"), "");
  assert.equal(harness.api.cleanFolderName("...highlights..."), "highlights");
});

test("generates individual image, video, and carousel filenames with extensions", async () => {
  const imageHarness = createHarness();
  const image = await saveSynthetic(imageHarness, samplePhoto());
  assert.equal(image.name, "photo.one_1.jpg");

  const videoHarness = createHarness();
  const video = await saveSynthetic(
    videoHarness,
    samplePhoto({
      uri: "https://cdn.example.test/media/reel.mp4",
      isVideo: true,
    }),
  );
  assert.equal(video.name, "reel_1.mp4");

  const carouselHarness = createHarness();
  const carousel = await saveSynthetic(
    carouselHarness,
    samplePhoto({ carouselIndex: 3 }),
    {
      filenameFormats: "-**file no**-_-**index**-",
    },
  );
  assert.equal(carousel.name, "3_1.jpg");
});

test("handles Reel, Story, and Highlight metadata and destination folders", async () => {
  const reelHarness = createHarness();
  const reel = await saveSynthetic(
    reelHarness,
    samplePhoto({
      uri: "https://cdn.example.test/media/reel.mp4",
      isVideo: true,
      audioTitle: "Original Audio",
    }),
    { filenameFormats: "-**audio title**-" },
  );
  assert.equal(reel.name, "Original Audio.mp4");

  const storyHarness = createHarness({
    href: "https://www.instagram.com/stories/sample_user/123/",
  });
  const story = await saveSynthetic(
    storyHarness,
    samplePhoto({
      id: "story-1",
      uri: "https://cdn.example.test/media/story.webp",
      createdAt: undefined,
      code: undefined,
    }),
    {
      filenameFormats: "-**timestamp**-",
      isGenFolder: true,
      isSplitFolder: true,
    },
  );
  assert.equal(story.name, "undefined.webp");
  assert.deepEqual(story.path, ["sample_user", "highlights", "latest"]);
  assert.deepEqual(storyHarness.folders, [
    ["sample_user"],
    ["sample_user", "highlights"],
    ["sample_user", "highlights", "latest"],
  ]);

  const highlightHarness = createHarness({
    href: "https://www.instagram.com/stories/highlights/987/",
  });
  highlightHarness.window.currentHighlight = {
    name: "  Summer: 2024  ",
    id: "highlight987",
  };
  const highlight = await saveSynthetic(
    highlightHarness,
    samplePhoto({ uri: "https://cdn.example.test/media/highlight.jpg" }),
    { isGenFolder: true, isSplitFolder: true },
  );
  assert.equal(highlight.name, "highlight_1.jpg");
  assert.deepEqual(highlight.path, ["sample_user", "highlights", "Summer 2024"]);
});

test("adds numeric suffixes for duplicate picker filenames and can reset them", async () => {
  const harness = createHarness();
  const photo = samplePhoto();
  const first = await saveSynthetic(harness, photo);
  const second = await saveSynthetic(harness, photo);
  const third = await saveSynthetic(harness, photo);
  assert.deepEqual(
    [first.name, second.name, third.name],
    ["photo.one_1.jpg", "photo.one_1.1.jpg", "photo.one_1.2.jpg"],
  );

  harness.api.resetDuplicateNames();
  const afterReset = await saveSynthetic(harness, photo);
  assert.equal(afterReset.name, "photo.one_1.jpg");
});

test("passes direct-download filenames to the background without local suffixing", async () => {
  const sent = [];
  const harness = createHarness();
  const context = vm.createContext({
    URL,
    Blob,
    console,
    window: harness.window,
    t: {
      createContext: () => ({}),
      useContext: () => ({}),
    },
    s: { unix: (timestamp) => ({ format: (pattern) => formatLocalTimestamp(timestamp, pattern) }) },
    ImageFormatType: { ORIGINAL: "none" },
    DownloadType: { AUDIO_ONLY: "AudioOnly" },
    W: () => "png",
    pe: () => ({ send: async (...args) => sent.push(args) }),
    __esuitFetch: async () => ({ blob: async () => new Blob(["synthetic"]) }),
  });
  vm.runInContext(
    `${extractFilenameCode()}
     this.download = generateAndSaveMedia;`,
    context,
  );
  await context.download({
    index: 1,
    filenameFormats: "-**original name**-",
    photo: samplePhoto(),
    formatType: "none",
    isGenFolder: false,
    isSplitFolder: false,
    isDirect: true,
    isDownloadVideoThumbnail: false,
    isAudioOnly: false,
    isMergingVideo: false,
  });
  assert.equal(sent[0].join("|"), [
    "downloadFileByUri",
    "https://cdn.example.test/media/photo.one.jpg?size=large",
    "photo.one.jpg",
  ].join("|"));
});

test("persists consecutive filename edits and uses each template for individual and bulk downloads", async () => {
  const defaultSettings = {
    filenameFormats: "-**original name**-",
    formatType: "none",
    isGenFolder: false,
    isSplitFolder: false,
    isDownloadVideoThumbnail: false,
    isMergingVideo: false,
    downloadType: "both",
  };
  const templates = [
    {
      rule: "-**file id**-",
      direct: "individual-A.jpg",
      bulk: "bulk-A.jpg",
    },
    {
      rule: "-**username code**-_-**file no**-",
      direct: "account-B_3.jpg",
      bulk: "account-B_3.jpg",
    },
    {
      rule: "-**user display name**-_-**index**-",
      direct: "Creator C_1.jpg",
      bulk: "Creator C_1.jpg",
    },
  ];
  const harness = createHarness();
  const settingsBridge = createMemoSettingsBridge(defaultSettings);
  const initialSettings = {
    ...defaultSettings,
    filenameFormats: templates[0].rule,
  };
  await settingsBridge.handlers.get("setUIMemoSettings")(initialSettings);
  let initialSettingsLoaded = false;

  harness.context.defaultDownloadSettings = {
    ...defaultSettings,
    isFullSpeed: false,
    requestDelay: 0,
    concurrentDownloads: 1,
    fetchingCountType: 0,
    fetchingCountByPhotosCountValue: 10,
    fetchingCountByPhotosDaysValue: 3,
    fetchingDateRangeFrom: null,
    fetchingDateRangeTo: null,
  };
  harness.context.FetchingCountType = { ALL: 0, BY_PHOTOS_COUNT: 1, BY_DAYS_COUNT: 2, BY_DATE_RANGE: 3 };
  harness.context.h = "synthetic-project";
  harness.context.createSettingsFeatureAccess = ({ onGetMemoSettings }) => {
    if (!initialSettingsLoaded) {
      initialSettingsLoaded = true;
      onGetMemoSettings(initialSettings);
    }
    return {
      checkIfCanUseWithModal: async () => true,
      setUIMemoSettings: (settings) =>
        settingsBridge.handlers.get("setUIMemoSettings")(settings),
      getFeatureLimitProcessTimeValue: ({ currentValue }) => currentValue,
    };
  };
  harness.contextValues.set(harness.callers.contexts.messages, {
    modalApi: {},
    messageApi: {
      success() {},
      warning() {},
    },
  });

  let settingsProvider = harness.renderSettingsProvider();
  settingsProvider = harness.renderSettingsProvider();
  const providerValue = () => settingsProvider.props.value;
  assert.equal(providerValue().filenameFormats, templates[0].rule);

  const directDownloads = [];
  harness.context.fetchInstagramMediaDetails = async () => [currentIndividualPhoto];
  harness.context.pe = () => ({
    async send(action, ...args) {
      if (action === "getUIMemoSettings")
        return settingsBridge.handlers.get("getUIMemoSettings")();
      if (action === "downloadFileByUri") {
        directDownloads.push(args);
        return;
      }
      throw new Error(`Unexpected message: ${action}`);
    },
  });
  const individualDownloader = harness.callers.individual({
    setIsDownloading() {},
  });
  harness.contextValues.set(harness.callers.contexts.history, {
    isFileIdDownloaded: () => false,
    appendDownloadedFile() {},
  });
  harness.contextValues.set(harness.callers.contexts.app, {
    folderName: undefined,
  });

  async function downloadWithCurrentTemplate(template, templateIndex) {
    if (providerValue().filenameFormats !== template.rule) {
      await providerValue().setFilenameFormats(template.rule);
      settingsProvider = harness.renderSettingsProvider();
    }
    assert.equal(providerValue().filenameFormats, template.rule);
    await providerValue().saveMemoSettings();
    assert.equal(
      (await settingsBridge.handlers.get("getUIMemoSettings")())
        .filenameFormats,
      template.rule,
    );

    const label = String.fromCharCode(65 + templateIndex);
    currentIndividualPhoto = samplePhoto({
      id: `individual-${label}`,
      authorName: `account-${label}`,
      fullName: `Creator ${label}`,
      carouselIndex: 3,
    });
    await individualDownloader.directDownload("synthetic-post");
    assert.equal(
      directDownloads.at(-1)[1],
      template.direct,
    );
    assert.equal(
      (await settingsBridge.handlers.get("getUIMemoSettings")())
        .filenameFormats,
      template.rule,
    );

    const savedSettings =
      await settingsBridge.handlers.get("getUIMemoSettings")();
    harness.contextValues.set(harness.callers.contexts.download, {
      downloadCountRef: { current: 0 },
      setPhotoStatus() {},
      resumeDownloadPayload: { current: null },
      increaseProcessedCount() {},
    });
    harness.contextValues.set(harness.callers.contexts.settings, {
      ...providerValue(),
      ...savedSettings,
      isSkipDownloadedFile: false,
    });
    await providerValue().saveMemoSettings();
    const bulkPhoto = samplePhoto({
      id: `bulk-${label}`,
      authorName: `account-${label}`,
      fullName: `Creator ${label}`,
      carouselIndex: 3,
    });
    await harness.callers.bulk().download(bulkPhoto);
    assert.equal(harness.writes.at(-1).name, template.bulk);
    assert.equal(
      (await settingsBridge.handlers.get("getUIMemoSettings")())
        .filenameFormats,
      template.rule,
    );
  }

  let currentIndividualPhoto = samplePhoto();
  for (let index = 0; index < templates.length; index++)
    await downloadWithCurrentTemplate(templates[index], index);
});

test("background download handler keeps the provided filename and uses Chrome downloads", async () => {
  const downloads = [];
  let handler;
  const context = vm.createContext({
    chrome: {
      downloads: {
        async download(options) {
          downloads.push(options);
        },
      },
    },
    xe: "Local Instagram Photo Downloader",
  });
  vm.runInContext(
    `${between(
      backgroundSource,
      "let disallowedFilenameUnicodeRegex =",
      "function sanitizeFilenameSegment(filename) {",
    )}
     ${between(
       backgroundSource,
       "function sanitizeFilenameSegment(filename) {",
       "function sanitizeFolderNameSegment(folderName) {",
     )}
     ${between(
       backgroundSource,
       "function sanitizeFolderNameSegment(folderName) {",
       "var DownloadType =",
     )}
     ${between(
       backgroundSource,
       "function registerDownloadFileByUriHandler(messagingClient) {",
       "const downloadedFilesIdBucketSchema =",
     )}
     this.registerDownloadHandler = registerDownloadFileByUriHandler;`,
    context,
  );
  context.registerDownloadHandler({
    on(action, callback) {
      assert.equal(action, "downloadFileByUri");
      handler = callback;
    },
  });

  await handler("https://cdn.example.test/media/photo.jpg", "custom/photo.jpg");
  assert.equal(downloads.length, 1);
  assert.equal(
    downloads[0].filename,
    "Local Instagram Photo Downloader/custom/photo.jpg",
  );
  assert.equal(downloads[0].url, "https://cdn.example.test/media/photo.jpg");
  assert.equal(downloads[0].conflictAction, "overwrite");
  assert.equal(downloads[0].saveAs, false);
});
