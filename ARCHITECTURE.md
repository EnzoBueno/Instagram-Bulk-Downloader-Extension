# Extension architecture (reconstruction notes)

This document records what can be inferred from the current unpacked extension. It is an architectural map, not a claim that the original source layout or build configuration has been recovered.

## What is available

- There are no `.map` files, `sourceMappingURL` comments, or embedded `sourcesContent` in the checked-in assets.
- The repository contains no `package.json`, lockfile, `tsconfig.json`, or Vite/Rollup/Webpack configuration. The tracked `src/` tree currently contains only the popup/options HTML and extension icons.
- The two available Git commits contain the preserved extension baseline and project guidance, not a separate source project.
- Hashed JavaScript asset names, module-preload code, `@vite-ignore`, and the `index.ts` naming suggest a Vite-style build with TypeScript inputs. This is an inference only; versions, build options, and dependency versions cannot be recovered from those hints.
- Dependency names can be identified in the bundles, but exact versions are generally unavailable. React reports version `18.3.1` in the shared UI bundle.

## Runtime entry points and component map

| Component | Current files | Responsibilities and dependencies |
| --- | --- | --- |
| Manifest and background entry | [`manifest.json`](./manifest.json), [`service-worker-loader.js`](./service-worker-loader.js), [`assets/index.ts-qnr4TIc5.js`](./assets/index.ts-qnr4TIc5.js) | MV3 service worker. The loader imports the background bundle. It wires Chrome runtime/tab messaging, local-storage buckets, subscription/feature state, dynamic content-script registration, context-menu actions, download handling, downloaded-file history, and resume cursors. It imports shared helpers and product configuration from `assets/index-C1oC9I1t.js` and `assets/const-DewCs8rR.js`. |
| Content-script bootstrap and bridge | [`assets/index.ts-loader-CPLeSQV3.js`](./assets/index.ts-loader-CPLeSQV3.js), [`assets/index.ts-BYWds_Pm.js`](./assets/index.ts-BYWds_Pm.js) | The manifest's static content script loads the module bootstrap. The small module forwards selected extension messages into the page and turns context-menu download messages into page events. |
| Instagram page integration | [`injects/proxy.js`](./injects/proxy.js), [`injects/index.js`](./injects/index.js), [`injects/index.css`](./injects/index.css) | The background registers the proxy at `document_start` and the vendor/app scripts at `document_end`, all in the page's `MAIN` world. The proxy wraps Instagram's React/module and Relay-store internals; the app bundle uses those hooks to add selection controls and UI, discover media, download media segments, maintain download state, and expose settings/actions. The stylesheet supplies injected UI styling. This integration depends on undocumented Instagram internals and is therefore a high-risk boundary for future changes. |
| Popup UI | [`src/pages/popup/index.html`](./src/pages/popup/index.html), [`assets/index.html-DwAgYr4P.js`](./assets/index.html-DwAgYr4P.js) | Mounts the popup React UI, extension links, and shared UI components. It imports from the shared UI/runtime chunks and product configuration. |
| Options UI | [`src/pages/options/index.html`](./src/pages/options/index.html), [`assets/index.html-BIQJl0Rs.js`](./assets/index.html-BIQJl0Rs.js) | Mounts the options/account interface from the shared UI bundle and passes extension identifiers/configuration. |
| Shared app/runtime code | [`assets/index-C1oC9I1t.js`](./assets/index-C1oC9I1t.js), [`assets/const-DewCs8rR.js`](./assets/const-DewCs8rR.js) | Shared message and extension integration helpers, account/product constants, and host-match configuration imported by the background and UI entries. |
| Shared UI and framework bundle | [`assets/index-D1RQGaBl.js`](./assets/index-D1RQGaBl.js), [`injects/vendors.js`](./injects/vendors.js) | Large shared bundles mixing framework/dependency code and application components. Identifiable libraries include React/ReactDOM, Ant Design and its icons, `lodash-es`, `dayjs`, `@ffmpeg/ffmpeg`, and `@ffmpeg/util`. The injected vendor bundle exposes dependencies through `window.download_albums_for_instagram_vendors`; the app also accesses React and modules exposed by Instagram itself. Do not treat either mixed chunk as a clean third-party-only file. |
| FFmpeg runtime | [`ffmpeg/ffmpeg-core.js`](./ffmpeg/ffmpeg-core.js), `ffmpeg/ffmpeg-core.wasm`, [`injects/assets/worker-CE5Z2-v2.js`](./injects/assets/worker-CE5Z2-v2.js), plus the FFmpeg worker wrapper embedded in `injects/index.js` | Local browser-side media processing for optional audio/video merging. The app invokes the FFmpeg wrapper and depends on the JavaScript core, WebAssembly binary, worker, and `@ffmpeg` packages. |
| Localization and static assets | [`_locales/`](./_locales/), [`src/assets/logo/`](./src/assets/logo/) | Chrome extension message catalogs and icons. Preserve the locale keys and manifest paths when moving sources or changing the build. |

### Startup and message flow

1. Chrome loads the MV3 service worker through `service-worker-loader.js`.
2. The worker installs handlers and registers the page-world proxy and app scripts for matching Instagram tabs.
3. The statically declared content-script bootstrap provides a small message/event bridge. The page-world scripts communicate with the extension through Chrome messaging and the injected page bridge.
4. Popup and options pages load their own entry modules and share the UI/runtime chunks.
5. Media work is performed in the browser; FFmpeg assets are local. Download bookkeeping and resume state are held in Chrome local storage.

## First-party versus bundled dependency code

The following app-focused bundles have been formatted with Prettier without changing their runtime paths:

- Background and shared runtime: `assets/index.ts-qnr4TIc5.js`, `assets/index-C1oC9I1t.js`, `assets/const-DewCs8rR.js`
- Page entries and small bridge: `assets/index.html-BIQJl0Rs.js`, `assets/index.html-DwAgYr4P.js`, `assets/index.ts-BYWds_Pm.js`
- Instagram integration and page bridge: `injects/index.js`, `injects/proxy.js`

The small loaders (`service-worker-loader.js` and `assets/index.ts-loader-CPLeSQV3.js`) were already readable. The large shared `assets/index-D1RQGaBl.js` and `injects/vendors.js`, the FFmpeg core/worker, and CSS were left untouched: they contain substantial third-party or mixed framework code, and their original package boundaries cannot be safely reconstructed from this snapshot alone.

## Filename generation reconstruction

Filename generation is implemented in the page-world app bundle, [`injects/index.js`](./injects/index.js), and is not shared with [`assets/index-C1oC9I1t.js`](./assets/index-C1oC9I1t.js). The background bundle, [`assets/index.ts-qnr4TIc5.js`](./assets/index.ts-qnr4TIc5.js), separately defines the default templates and sanitizes the product-folder segment before calling Chrome Downloads. The defaults are duplicated across the app and background configuration; preserve both copies and the `filenameFormats` setting when changing them. Externalizing presets into a shared configuration file is intentionally deferred until the source modules and build pipeline are reconstructed. Until then, keep the two preset lists synchronized, preserving their strings, order, and default selection.

| Reconstructed identifier | Responsibility and dependencies |
| --- | --- |
| `filenameTagPrefix`, `filenameTagSuffix`, `filenameFields`, `filenameTemplatePresets` | Define `-**field**-` syntax, the supported placeholder metadata, and the nine built-in presets. The field table is also passed to the naming-rule UI. |
| `normalizeFilenameRule`, `renderFilenameTemplate`, `stripFilenameControlCharacters` | Normalize editor input and substitute field values. Date/time placeholders use the app's Day.js binding (`s.unix(...).format(...)`) in local time. |
| `getFileExtensionFromUrl`, `getBasenameFromUrl`, `padNumberWithLeadingZeroes`, `removeFileExtension` | Extract URL path parts and format names/indexes. `original name` uses the final URL pathname component without its last extension. |
| `sanitizeFilename`, `sanitizeFolderName` | Apply filesystem-compatible cleanup to generated names and folder segments. The rules remove disallowed symbols/characters, dot-only and reserved Windows names, collapse whitespace, truncate to 255 UTF-16 code units, remove tildes/double dots, and trim; folder names also lose leading/trailing dots. |
| `generateAndSaveMedia` | Main app-side generator called by the regular download flow and additional media workflows. It uses media metadata, `filenameFormats`, optional feature-limited setting values, selected image format, audio/video state, and folder preferences. |
| `resolveMediaFolderSegments`, `getInstagramCollectionFolderSegments` | Resolve author/custom folders and Story/Highlight/collection destinations. Stories and Highlights affect folders, not the filename template itself. |
| `saveMediaBlob`, `getSelectedDownloadDirectoryHandle`, `getOrCreateDirectoryHandle` | Picker path using `window.showDirectoryPicker`, file/directory handles, writable files, and `__esuitFetch`. Picker duplicates use `window.downloadedFilenameCountMap`, appending `.1`, `.2`, etc. before the final extension; the existing reset helper clears that map. |
| `registerDownloadFileByUriHandler`, `sanitizeFilenameSegment`, `sanitizeFolderNameSegment` | Background message handler for `downloadFileByUri`. It prepends the sanitized product folder and invokes `chrome.downloads.download` with `conflictAction: "overwrite"`. Direct downloads do not use the picker duplicate counter. |

The app supplies each transformer with `index`, `carouselIndex`, `createdAt`, `id`, `authorName`, `fullName`, `uri`, `code`, and `audioTitle` from its media object; `index` itself comes from the download caller. These are the current placeholder meanings and pre-sanitization outputs:

| Placeholder | Metadata source and behavior | Output and unavailable-data behavior |
| --- | --- | --- |
| `user display name` | `fullName` when truthy; otherwise `authorName`. | Sanitized name text. If both are missing/falsy, sanitization receives `undefined` and throws; there is no final display-name fallback. |
| `index` | Caller-supplied download-order index (current callers generally start at 1 and account for resume offsets). | `String(index)`; no padding. Missing value becomes `"undefined"`. |
| `date` | `createdAt`, interpreted as Unix seconds by Day.js in local time. | `YYYY_MM_DD__HH_mm_ss`; missing/invalid timestamp formats as `"Invalid Date"`. |
| `time` | Same timestamp and timezone behavior as `date`. | `HH_mm_ss`; missing/invalid timestamp formats as `"Invalid Date"`. |
| `timestamp` | Raw `createdAt`; no date conversion. | `String(createdAt)` in seconds as supplied; missing value becomes `"undefined"`. |
| `short code` | `code` (the media/post shortcode). | `String(code)`; missing value becomes `"undefined"`. |
| `file id` | `id` (media identifier). | `String(id)`; missing value becomes `"undefined"`. |
| `username code` | `authorName` (account username/handle, not `code`). | `String(authorName)`; missing value becomes `"undefined"`. |
| `original name` | Final component of `uri`'s URL pathname; strips its last extension. Query strings are not part of the pathname. | Basename without its final extension. A valid URL with no basename yields an empty string; missing or invalid URL throws. |
| `0index` | Caller-supplied download-order `index`. | String padded with leading zeroes to a minimum width of 2; no truncation. Missing value remains `"undefined"` because it already exceeds the width. |
| `00index` | Caller-supplied download-order `index`. | Same behavior, minimum width 3; missing value remains `"undefined"`. |
| `000index` | Caller-supplied download-order `index`. | Same behavior, minimum width 4; missing value remains `"undefined"`. |
| `date us` | `createdAt`, interpreted in local time. | Day.js `MM/DD/YYYY`; final filename sanitization removes `/`, so the filename contains `MMDDYYYY`. Missing/invalid timestamp formats as `"Invalid Date"`. |
| `years` | Year component of `createdAt` in local time. | `YYYY`; missing/invalid timestamp formats as `"Invalid Date"`. |
| `months` | Month component of `createdAt` in local time. | `MM` (01–12); missing/invalid timestamp formats as `"Invalid Date"`. |
| `days` | Day-of-month component of `createdAt` in local time. | `DD` (01–31); missing/invalid timestamp formats as `"Invalid Date"`. |
| `hours` | Hour component of `createdAt` in local time. | `HH` (24-hour clock); missing/invalid timestamp formats as `"Invalid Date"`. |
| `minutes` | Minute component of `createdAt` in local time. | `mm` (00–59); missing/invalid timestamp formats as `"Invalid Date"`. |
| `seconds` | Second component of `createdAt` in local time. | `ss` (00–59); missing/invalid timestamp formats as `"Invalid Date"`. |
| `audio title` | `audioTitle`. | Sanitized title text; null/undefined falls back to `"audio"`, while an empty string remains empty. |
| `file no` | `carouselIndex` (carousel position), not the download-order `index`. | `String(carouselIndex ?? 1)`; null/undefined falls back to `"1"`, otherwise used as-is without padding or incrementing. |

After substitution, the whole generated name is sanitized; fields that contain unsafe characters can therefore have a different final filename than their raw output above. Missing/invalid date formats remain `"Invalid Date"` rather than receiving a fallback. The generated extension comes from the media URL's final pathname segment; audio-only output uses `.m4a`, and converted images replace the original extension with the selected format.

The app and background retain the existing `filenameFormats` configuration field, `filenameRule` feature key, `downloadFileByUri` message, and `window.downloadedFilenameCountMap`. Automated coverage lives in [`tests/filename-generation.test.mjs`](./tests/filename-generation.test.mjs); it uses synthetic metadata, mocked storage/download APIs and local timestamp formatting, with no Instagram requests or personal download history.

Filename preferences are persisted by the background `setUIMemoSettings`/`getUIMemoSettings` handlers. Bulk processing also passes the rule through `getFeatureLimitProcessTimeValue`; when `filenameRule.needUpgrade` is true and the current index exceeds its limit, that helper intentionally returns the feature's default memo value instead of the saved custom rule. This changes only the effective rule used for that download, not the stored preference. Individual memo-based downloads pass the retrieved `filenameFormats` directly and do not use that limiter callback.

The settings editor reports changes through `setFilenameFormats`, which normalizes the rule before updating provider state. Saving and download initiation persist the provider's current `filenameFormats`; keep this edit-to-state-to-save path synchronized when renaming the normalizer.

## Settings and preferences reconstruction

The app's memo settings are declared twice by design: the injected page app's `defaultDownloadSettings` in [`injects/index.js`](./injects/index.js) initializes the settings UI, while the background's `defaultDownloadSettings` in [`assets/index.ts-qnr4TIc5.js`](./assets/index.ts-qnr4TIc5.js) supplies worker-side defaults and feature-limit values. Keep both objects, their keys, and defaults compatible; they are not consolidated in this phase.

| Reconstructed identifier | Responsibility |
| --- | --- |
| `defaultDownloadSettings`, `FetchingCountType` | App defaults and numeric fetch-quantity modes (`ALL=0`, `BY_PHOTOS_COUNT=1`, `BY_DAYS_COUNT=2`, `BY_DATE_RANGE=3`). The background has a separate default object and shares its default values. |
| `registerUIMemoSettingsHandlers` | Background `getUIMemoSettings` / `setUIMemoSettings` handlers; uses the existing `app-3.0.0` key in `chrome.storage.local`. |
| `createSettingsFeatureAccess` | Injected-app message adapter, initial preference retrieval, and existing feature/entitlement gates for selected settings. Message names and feature keys remain unchanged. |
| `DownloadSettingsContext`, `DownloadSettingsProvider` | React context for settings state and setters. The provider loads saved preferences once on mount, updates its own state through setters, and exposes `saveMemoSettings`. |
| `FetchingQuantityControls`, `DownloadSettingsPanel`, `BulkDownloadDialog`, `DownloadOptionsDialog` | Settings controls, options UI, bulk-start dialog, and explicit Save action. The bulk-start dialog invokes the save callback before starting bulk work; the options dialog invokes it from the Save button. |
| `createBulkMediaDownloader`, `createCollectionDownloadPipeline`, `createIndividualDownloadActions`, `downloadCurrentPostFromShortcut`, `AudioDownloadButton`, `HighlightDownloadControls`, `generateAndSaveMedia` | Bulk and individual download callers. Bulk uses the provider's current state; direct individual, hotkey, and audio flows retrieve the persisted object through `getUIMemoSettings` and pass their relevant fields to the generator. |

Each memo setting below is a property of the object stored under `chrome.storage.local["app-3.0.0"]`. The background writes the object received in `setUIMemoSettings` without validation or migration. Retrieval merges it over defaults (`{ ...defaultDownloadSettings, ...storedSettings }`), so omitted properties use current defaults and unknown stored properties are returned by the background.

| Field | Type and default | Main consumers |
| --- | --- | --- |
| `isFullSpeed` | boolean; `false` | Account-request pacing in `createAccountRequestThrottle` and request-delay bypass in `createRequestDelayController`; enabling it also uses the existing disclaimer acknowledgement in `persistLocalStorage`. |
| `isSkipDownloadedFile` | boolean; `false` | Existing-file checks and collection enumeration in `createBulkMediaDownloader` and `createCollectionDownloadPipeline`. |
| `isDownloadVideoThumbnail` | boolean; `false` | `generateAndSaveMedia` thumbnail handling for video items. |
| `isGenFolder` | boolean; `false` | Folder generation in `resolveMediaFolderSegments` and the download callers. |
| `isSplitFolder` | boolean; `false` | Category/collection subfolders in `resolveMediaFolderSegments`. |
| `downloadType` | string; `"both"` (`"VideosOnly"`, `"ImagesOnly"`, `"AudioOnly"` are also used) | Bulk media filtering and audio-only selection. |
| `formatType` | string; `"none"` (original; image choices are `"image/jpeg"`, `"image/png"`, and `"image/webp"`) | `generateAndSaveMedia` image conversion and extension selection. |
| `filenameFormats` | string; `"-**original name**-"` | Filename template rendering in `generateAndSaveMedia`. Feature limits may select the feature's default value for a bulk item without changing the saved preference. |
| `requestDelay` | number of seconds; `0` | `createRequestDelayController` request pacing; `isFullSpeed` bypasses this delay. |
| `fetchingCountType` | number; `0` (`ALL`) | Fetch quantity mode in `FetchingQuantityControls` and `createMediaQuantityGuard`. |
| `fetchingCountByPhotosCountValue` | number; `10` | Maximum item count in `createMediaQuantityGuard` when mode is `BY_PHOTOS_COUNT`. |
| `fetchingCountByPhotosDaysValue` | number of days; `3` | Lookback window in `createMediaQuantityGuard` when mode is `BY_DAYS_COUNT`. |
| `fetchingDateRangeFrom` | number or `null`; `null` | Inclusive start timestamp in seconds for date-range filtering in `createMediaQuantityGuard`; UI stores the selected day's start. |
| `fetchingDateRangeTo` | number or `null`; `null` | Inclusive end timestamp in seconds for date-range filtering in `createMediaQuantityGuard`; UI stores the selected day's end. |
| `isMergingVideo` | boolean; `false` | Optional video/audio merge path in `generateAndSaveMedia`. |
| `concurrentDownloads` | number; `1` | Maximum simultaneous per-media downloads in `createCollectionDownloadPipeline`. |

Settings controls retain their existing coupling: enabling `isSplitFolder` also enables `isGenFolder`, and disabling `isGenFolder` disables `isSplitFolder`. Changing `fetchingCountType` resets the associated count, day, or range value to its default. Setters for feature-gated values continue to call `createSettingsFeatureAccess`; the entitlement rules and feature/message keys were not changed.

The popup and options page bundles do not define or consume this memo-settings object; these download preferences are edited in the injected app's Options UI. Account/subscription state and feature entitlements are separate from user memo settings: `customerDataV2` stores account data, `features` stores feature enablement/trial state, and `persistLocalStorage` stores extension key/value entries such as dismissed prompts. `downloadedFilesId` is download history, and `resumeCursor` is resumable collection progress. Those storage buckets must not be reset or treated as user settings.

The settings provider starts with app defaults and then receives `getUIMemoSettings` asynchronously on mount. Field setters update page-local React state; they do not write storage immediately. The explicit Save button and the bulk-download start action call `saveMemoSettings`. The direct individual, hotkey, and audio download flows read the current stored object instead, so edits not yet saved are not necessarily used by those paths. Date-range state and the `FetchingCountType.ALL` state initializer also repeat values from the default object; their present values match but are additional drift points.

### Settings findings not fixed in this phase

- `saveMemoSettings` calls the asynchronous persistence adapter without returning or awaiting it. The Save button can report success before storage confirms completion, and bulk processing starts immediately afterward. This phase records the existing behavior; it does not change it.
- The background getter retains unknown stored keys, but the React provider reconstructs a fixed object of known keys when saving. An unknown key therefore survives retrieval but is dropped on the next app-side save. The synthetic test records this current behavior.
- Settings are loaded once per provider mount. The worker's storage-change listener refreshes feature data, not `app-3.0.0`, so an already-open second Instagram tab can retain stale settings and later overwrite a newer save when it saves or starts a bulk download.
- The asynchronous initial settings request has no error handler or loading guard. If it fails, defaults remain usable and a subsequent save can replace the existing stored object.
- `getUIMemoSettings` awaits `getFeaturesDataByPlan` before reading settings, but does not use the returned value. A failure in that unrelated lookup can prevent preference retrieval.

## Legacy account, subscription, and feature-access dependencies

The recovered account subsystem is reachable, not dead code. The service-worker entry calls `At`, which registers account actions through `dt` and account message forwarding through `Dt`; it also starts `bt`, the feature-access manager. The popup mounts the shared customer provider and profile UI, and the options entry mounts the account/options interface. Login, subscription, and upgrade controls are therefore still present even though they are not required to use the core downloader.

The current call paths couple these subsystems:

1. The popup customer provider requests `getCustomerData` when mounted. The handler reads `customerDataV2` from local storage. With no `uid`, it returns no customer and does not start subscription revalidation.
2. With a saved `uid`, `getCustomerData` dispatches `reFetchCustomerData` when `lastCheckAt` is more than 24 hours old. A user-requested refresh and the external login callback can also force revalidation. Revalidation requests the subscription service using a token derived from the saved UID and project ID, fetches ESUIT feature configuration, updates `customerDataV2`, and refreshes page feature data.
3. `bt` installs a matching-Instagram-tab listener. On navigation it builds the page's feature state; this path calls `getCustomerData`. The same feature calculation is requested by `getUIMemoSettings`, which waits for `getFeaturesDataByPlan` before returning memo settings, and by feature-consumption handlers used during download flows.
4. The injected settings provider calls `getUIMemoSettings` on mount. Its access adapter applies the page feature state to optional settings, including image format, filename rules, resume, skip-downloaded-file, and video merging. Bulk and video download actions also consume feature/free-trial state. Separately, the popup's legacy upgrade check requests `static-data.esuit.dev` for a stored non-premium customer, even when the subscription record is recent.

These are distinct storage contracts: `customerDataV2` contains `uid`, email, payment and plan fields, subscription status, and its last-check timestamp; `features` contains feature enablement and trial counters; `app-3.0.0` contains user memo settings; and `persistLocalStorage` contains extension key/value preferences such as dismissed prompts. Do not treat account or feature state as memo settings, and do not clear or migrate any of these buckets as part of future account cleanup.

Mocked runtime checks against the extracted worker handlers found no subscription or feature-catalog requests for empty storage across popup, matching-tab, settings, and download-feature paths. A stale legacy UID caused revalidation when those paths were invoked. A recent Free/Basic legacy customer avoided subscription revalidation but still caused the popup upgrade check to request feature-catalog data; a Premium customer did not. These checks used synthetic storage and mocked `fetch`, not a live service or browser profile.

For reconstruction, isolate account transport and customer persistence from feature policy, and isolate both from `app-3.0.0` settings. Removing only account UI will not remove background revalidation: feature initialization and download feature-consumption paths can still invoke it. Removing or bypassing feature management can change optional setting limits, upgrade/free-trial prompts, and download-time behavior. Defer production changes until all three boundaries have independent mocked tests; preserve account-free core downloads and the existing memo-settings, download-history, and resume behavior.

## File management and media processing reconstruction

The file pipeline starts in the page-world app bundle, [`injects/index.js`](./injects/index.js). `createBulkMediaDownloader`, individual-download actions, audio controls, and other post-level callers pass a normalized media object and the current saved settings to `generateAndSaveMedia`. The object keeps the existing Instagram fields such as `uri`, `thumbnail`, `id`, `authorName`, `isVideo`, and optional `audioUrl`, `hightestSource`, and `saveFolderPath`; video sources can include `uri`, `segmentBase`, and `codec`. This phase only renamed resolved identifiers. It did not change media fields, request algorithms, filename rules, settings, feature gates, or message contracts.

### Data flow to a local file

1. `generateAndSaveMedia` renders a filename from the existing template and media metadata, applies the existing filename sanitizer, resolves author/collection folders, and applies the configured image-format rule. Folder segments pass through the existing folder sanitizer.
2. For a non-video image conversion, `getRemoteMediaContentType` sends a `HEAD` request. If the returned content type differs from the requested format, the page fetches the image as a Blob, `convertImageBlobToFormat` loads it into an `Image`, draws it to a canvas, and obtains a converted Blob with `canvas.toBlob`. A temporary object URL becomes the media URI and the filename extension is changed by `getImageFormatExtension`.
3. Audio-only downloads use `audioUrl` directly when present. Otherwise, when `hightestSource.audio` is available, `fetchSegmentedMedia` retrieves the initialization and index ranges, `parseSegmentIndex` uses `BinaryDataReader` to derive media byte ranges, and `fetchMediaSegment` requests each fragment. `appendByteRangeToMediaURL` encodes inclusive endpoints as Instagram's existing `bytestart`/`byteend` query parameters; it does not send an HTTP `Range` header. Up to ten media fragments are requested concurrently and assembled in index order into an audio Blob and object URL.
4. When video merging is enabled and both `hightestSource.video` and `.audio` exist, the same segmented retrieval runs for each stream. Their Blobs are queued through `queueVideoMerge` to serialize access to one FFmpeg instance. `loadFFmpeg` loads the existing local core/WASM through the existing `@ffmpeg/ffmpeg` and `@ffmpeg/util` vendor exports; `mergeVideoFiles` probes the audio codec and executes the existing stream-copy mux. On a merge failure, the existing behavior reports the error and falls back to `media.uri` rather than rejecting immediately.
5. In directory-picker mode, `useDirectoryPicker` obtains the root through `showDirectoryPicker` and `requestPermission`; `getOrCreateDirectoryHandle` creates/caches nested folders. Duplicate names are counted in the page's `window.downloadedFilenameCountMap`, with a numeric suffix inserted before the final extension. `saveMediaBlob` fetches the selected URI as a Blob, obtains a file handle, awaits `createWritable`, `write`, and `close`. A requested video thumbnail is written afterward as a separate `.thumbnail.<extension>` file.
6. In direct-download mode, the page sends the unchanged `downloadFileByUri` message with the URI and relative filename. The background's `registerDownloadFileByUriHandler` prepends the sanitized product folder and awaits `chrome.downloads.download` with the established `conflictAction: "overwrite"` and `saveAs: false` options. Unlike the picker path, Chrome Downloads chooses the final local path. The page currently does not await either direct-download message or the optional thumbnail message, and the Chrome API's returned download ID is not a completion event.

### Runtime boundaries and dependencies

| Work | Execution context and dependencies |
| --- | --- |
| Instagram media metadata and network retrieval | Page `MAIN` world in `injects/index.js`; uses the page's `fetch`, the `__esuitFetch` diagnostic wrapper, and Instagram-provided URLs/segment metadata. The wrapper logs/rethrows network exceptions but does not check HTTP response status. |
| Image conversion and file-system picker writes | Same page world; uses `Blob`, `URL.createObjectURL`, `Image`, canvas/2D context, `File`, and the browser File System Access API. Directory handles are page-local globals and are not persisted to extension storage. |
| Video/audio merge | Page app's FFmpeg client and `@ffmpeg/util` exports; the existing FFmpeg worker source is embedded in the bundle and the core JavaScript/WASM are loaded from the extension's local `ffmpeg/` directory. No FFmpeg binary, worker, or vendor implementation was changed. |
| Direct Chrome download | Message crosses from page code through the existing runtime messaging client to the extension background in `assets/index.ts-qnr4TIc5.js`; only the background calls `chrome.downloads.download`. The `downloadFileByUri` contract and settings/storage schemas are unchanged. |

### Existing defects and uncertainties recorded, not fixed

- Neither ordinary media fetches nor segment fetches validate `response.ok`/HTTP status. A resolved 4xx/5xx response can therefore be treated as media bytes and written. Segmented requests have no per-segment retry or cancellation; a rejected request rejects the batch while already-started requests continue.
- `getRemoteMediaContentType` catches every probe failure and returns an empty string, which causes the conversion path to fetch/decode the image anyway. `loadImageElement` has no image-error rejection path, and the conversion callback does not validate a null Blob from `canvas.toBlob`.
- Temporary object URLs use fixed revocation timers (2 seconds for converted images, 60 seconds for extracted audio, and 5 seconds for merged video), rather than being released after a confirmed consumer finishes. Direct mode passes those URLs across the runtime-message boundary; whether every browser/URL origin combination remains readable by Chrome Downloads needs manual verification.
- FFmpeg temporary files and progress/log listeners are cleaned up on the success path. If probing, muxing, or a later write fails, the catch path reports/falls back but does not delete all FFmpeg virtual-filesystem entries or unregister listeners. The generated FFmpeg worker object URL is also not revoked.
- The picker awaits `requestPermission` but ignores its returned permission state; a resolved `"denied"` result can still resolve the picker request as successful. `saveMediaBlob` propagates fetch/write/close failures, but has no `finally` path to close or abort a writable when `write` rejects.
- Picker duplicate tracking is in-memory and reset with the dialog. Existing destination files are not checked before `getFileHandle`/`createWritable`; after reload, a same-name picker write can replace a pre-existing file. Direct downloads explicitly use `"overwrite"`. Picker writes the main media before its optional thumbnail, so a thumbnail failure can report the item as failed after the main file has already been saved.
- Direct media and thumbnail messages are fire-and-forget from the page. A rejection/Chrome Downloads failure is not propagated to the caller, which can mark the item complete before the worker has accepted the request. A successful `chrome.downloads.download` promise indicates a download was started, not that it finished saving.

### Future extraction candidates

Once source modules exist, keep these responsibilities separate rather than moving the current bundle logic wholesale: `src/content/downloads/media-fetch.js` for ordinary and segmented retrieval; `src/content/downloads/image-transforms.js` for MIME probing/canvas conversion; `src/content/downloads/ffmpeg.js` for the serialized merge queue and local worker/core lifecycle; `src/content/downloads/file-system.js` for picker, permissions, directory handles, duplicate names, and writable cleanup; and `src/background/downloads.js` for the existing `downloadFileByUri` worker boundary and Chrome Downloads behavior. This phase deliberately leaves those production bundles and contracts in place.

Focused synthetic coverage is in [`tests/media-file-management.test.mjs`](./tests/media-file-management.test.mjs): it checks inclusive segmented URL ranges and fragment order, awaited Blob writes, and canvas conversion/resource release. It does not emulate Chrome's File System Access implementation, run FFmpeg/WASM, or contact Instagram.

## Download orchestration reconstruction

The download scheduler runs in the injected page app. Instagram enumeration is supplied through the `fetchQueryRef` callback installed by `DownloadDialogContainer`; the background worker handles Chrome Downloads requests and persists download history and resume cursors. The refactor only renamed resolved identifiers. The contexts, object fields, settings, message names, feature gates, and processing order remain unchanged.

### Identifier-renaming audit tooling

[`scripts/audit-renames.mjs`](./scripts/audit-renames.mjs) preserves the scope-aware AST audit used during reconstruction as a Node-only development tool. Run `npm ci` once, then `npm run audit` to compare the current working tree with `HEAD`, or `npm run audit -- --base <commit> injects/index.js` to select a baseline and source file. With no file arguments it checks tracked and untracked first-party `.js`, `.mjs`, and `.cjs` files; bundled asset directories, the FFmpeg runtime, the injected vendor bundle, development scripts, and tests are excluded by default. Explicit `.js`/`.mjs`/`.cjs` paths must be present in the baseline commit and can opt a specific bundled file into the same strict checks, for example `npm run audit -- --base <commit> assets/index.ts-qnr4TIc5.js`; this only changes file selection, not audit criteria.

The audit parses each version with Espree, resolves lexical references with `eslint-scope`, compares binding identities at corresponding AST paths, reports newly unresolved references, and normalizes bound identifiers before comparing AST structure. A nonzero exit status indicates parse/scope errors, changed bindings, newly unresolved references, missing files, or other structural differences. It is intended for identifier-only transformations: semantic changes, moved/reordered code, modified literals/properties, or changed control flow should fail rather than be approved. Scope matching uses AST traversal order and declaration order, so substantial structural edits can produce cascading diagnostics. It does not model browser globals or prove runtime behavior; unchanged unresolved names are tolerated, and browser/runtime testing remains separate. These checks do not import extension code into Chrome, invoke the extension runtime, or produce/modify bundles.

| Reconstructed identifier | Responsibility and dependencies |
| --- | --- |
| `DownloadDialogView`, `DownloadDialogContext`, `DownloadDialogContainer`, `DownloadDialogController`, `DownloadDialog` | Hold the open/view/collection/folder state and the current enumeration callback; mount the settings, lifecycle, resume, and history providers while the dialog is open. The controller exposes the existing imperative `show`/`hide` behavior. |
| `BulkDownloadStep`, `DownloadLifecycleContext`, `DownloadLifecycleProvider` | Track `OPTIONS`/`SELECTING`/`DOWNLOADING`/`DONE` and the mutable media list, manual-stop flag, current counts, fetch/request-delay indicators, resume payload, and scan-complete flag. Closing the dialog resets these refs and duplicate picker-name counts. Context property names are intentionally unchanged. |
| `createCollectionDownloadPipeline` | Fetches pages, applies the quantity guard, filters malformed/already-queued media, schedules media workers up to `concurrentDownloads`, retries eligible failures, and holds in-memory pause state. `startFetchAndDownload`, `processMediaBatch`, and `downloadMediaWithRetries` are its internal stages. |
| `createBulkMediaDownloader`, `generateAndSaveMedia` | Apply skip/type settings, assign the resumed filename index, generate/write each file, update per-item status and counters, and add successful media IDs to download history. |
| `getBulkDownloadProgress`, `BulkDownloadProgress`, `BulkDownloadDialog` | Derive the progress display from processed/fetched counts and the configured item limit; start, stop, resume, and finish a bulk run; show skipped failures and the final status summary. |
| `ResumeCursorContext`, `ResumeCursorProvider`, `ResumeDownloadControl` | Load a collection cursor from the background, expose resume/update/remove operations, apply the existing resume entitlement and directory-picker checks, and pass the cursor into a new bulk run. |
| `DownloadHistoryContext`, `DownloadHistoryProvider`, `useDownloadHistory` | Load the existing `downloadedFilesId` bucket and expose downloaded-ID lookup, append, and clear operations. Appends are buffered and sent to the background through the existing `appendDownloadedFilesId` message. |
| `createIndividualDownloadActions`, `downloadCurrentPostFromShortcut`, `AudioDownloadButton`, `SelectMediaDownloadDialog`, `HighlightDownloadControls` | Coordinate post-level, hotkey/context-menu, audio-only, selected-media, and Highlight workflows. These are separate sequential paths; they do not all use the collection queue or its progress/history bookkeeping. |

### Bulk lifecycle and state transitions

1. `DownloadDialogContainer` installs a `fetchQueryRef` when opened for a collection or selection flow. `DownloadLifecycleProvider` starts with stop set, step `OPTIONS`, empty media, zero counters, and an unset resume payload. Closing resets lifecycle refs and the in-page duplicate filename map.
2. The bulk start handler saves the current settings, clears the skipped-error list and pause state, clears the stop flag, enters `DOWNLOADING`, and calls `startFetchAndDownload`. Resume first checks the existing entitlement and directory picker, copies the saved cursor to `resumeDownloadPayload`, then continues from its cursor/index.
3. Each collection page is fetched serially. The query receives the unchanged `isSkipDownloadedFile` config and history lookup/append methods. Quantity limiting and validation occur before media are added to `photosArrRef`; each accepted page increments `totalMediaFound`.
4. The page's `needSavedCursor` triggers a resume-cursor update before its media batch is drained, but the provider does not await the worker message. `processMediaBatch` launches `downloadMediaWithRetries` workers and waits at the configured concurrency cap. Successful, skipped, and terminally failed items receive `done`, `skip`, or `error` status; `processedCountRef` tracks these outcomes.
5. After a successful media write, `downloadCountRef` increments the attempted-download index, `appendDownloadedFile` records the media ID for the throttled history write, and a short per-item delay is applied. Existing-history/type skips increment processed count but do not consume a download index. A generation failure does consume an index because that counter increments before the write.
6. Between pages, the pipeline applies account-request pacing unless the page says to skip waiting, applies `requestDelay` unless `isFullSpeed` is enabled, and checks the manual-stop ref. The progress UI uses the configured count limit while scanning, then the fetched count when scanning is complete.
7. HTTP 429/authentication restrictions pause the run. Enumeration pauses retain their continuation fields; media pauses retain waiting media in memory. Other enumeration failures are retried up to three attempts (GraphQL schema errors stop immediately); other media failures are retried up to three attempts and then included in the skipped summary. A finished page chain marks enumeration complete, waits two seconds, and requests resume-cursor removal; it does not mean every item downloaded successfully.
8. Individual post actions fetch the post media and saved settings, then generate files sequentially. The hotkey/context-menu path has its own lock and `finally` cleanup; the audio path has its own spinner and `finally`; selected-media and Highlight flows fetch their own item arrays and loop separately.

The queue and lifecycle depend on the page-app settings/context providers, `fetchQueryRef` adapters for the active Instagram collection, `generateAndSaveMedia` for filename and file writing, and the background message client for history/resume persistence. The worker's storage buckets remain `downloadedFilesId` and `resumeCursor`; messages remain `getDownloadedFilesId`, `appendDownloadedFilesId`, `clearDownloadedFilesId`, `getResumeCursor`, `setResumeCursor`, `removeResumeCursor`, and `downloadFileByUri`.

### Orchestration findings not fixed in this phase

- **High-priority data-integrity defect, manually confirmed in Chrome during Phase 4C:** Resuming an interrupted profile download can silently omit multiple entire posts. The suspected cause is that pagination checkpoints advance before the corresponding media queue finishes; the exact ordering/persistence failure still needs to be isolated. Defer correction until download orchestration and resume have been extracted into independent modules. Do not patch the current bundle as part of this follow-up.
- Stop is cooperative, not abortive: it prevents scheduling later media/pages but does not cancel in-flight fetches or writes. If stop is set while `ifHaveMore` is true, the current page's unstarted waiting media remain in memory, the next page is not fetched, and the current resume cursor is retained. If stop is set while the final page is being drained, the caller still sees `ifHaveMore === false`, marks enumeration complete, waits two seconds, and requests cursor deletion even when some media remain `waiting`; both the waiting media and its durable recovery point are then lost. The synthetic final-page cancellation test records this.
- Resume cursors are advanced from `needSavedCursor` before a page's media batch finishes, and the provider does not await the `setResumeCursor` message. This is the suspected mechanism behind the manually confirmed whole-post omission above: an interruption/reload after the cursor update can resume after that page without serializing its still-waiting media; an interruption before the worker persists the message can also leave the prior cursor. The in-memory 429/auth pause retains only the current page's waiting items and is lost on reload.
- On enumeration HTTP 429/auth pauses thrown by the query adapter, the continuation currently assigns the saved-route boolean (`true` or `false`) to `nextParams` instead of the page's actual `nextParams`. A saved-route retry therefore resumes with a boolean where adapters expect page state; a non-saved route restarts without page state. The original `resumeCursor` argument is preserved only if one was supplied to that fetch. This was not changed.
- If an adapter returns `pauseError` as part of a page result, the pipeline does persist/request the returned `needSavedCursor` and retains the returned `nextParams`; this differs from an exception thrown during enumeration. Profile Reels and combined posts/Reels adapters encode additional pending IDs/cursors in prefixed JSON strings, but the encoded adapter state still does not include media already accepted into the separate page batch.
- Routes whose collection adapter returns an empty `collectionId` (including Saved All Posts and the profile Saved tab) make `ResumeCursorProvider.updateResumeCursor` and `removeResumeCursor` no-ops. No collection-level recovery record is created or removed for those routes. A late `getResumeCursor` response can also overwrite state after the provider's route/dialog dependencies change; the effect has no stale-response guard.
- Enumeration completion and download success are separate. A media item that exhausts retries is marked `error`, increments processed count, and is included in the skipped-error warning and final status counts; it does not reject the page batch. If enumeration has no more pages, the pipeline still marks scan complete and requests cursor deletion. A fatal terminal enumeration error instead propagates to the dialog error modal and leaves the last stored cursor untouched.
- `downloadCountRef` advances before file generation, so an exhausted/failed media item consumes a filename/resume index. `processedCountRef` counts completed, filtered, and terminally failed items and is not the same counter.
- `createIndividualDownloadActions` clears its downloading flag only on success. A metadata/settings/generation rejection can leave that individual UI in its loading state; the separate hotkey and audio paths do have `finally` cleanup.
- Download-history writes are buffered behind a five-second throttle and have no explicit provider-unmount flush. Verify that pending IDs survive closing the page or extension context promptly after a download.
- The configured request-delay indicator is set only when the delay exceeds one second, although a one-second delay is still awaited. This is a display limitation, not a scheduler change in this phase.

### Phase 4B error, retry, and resume reconstruction

This phase only renames identifiers in the existing error, retry, collection-adapter, and resume-storage paths. No retry policy, message name, storage key/schema, feature gate, pause transition, cleanup action, or error string is changed.

- GraphQL transport requests use `GRAPHQL_RETRY_OPTIONS` (`maxRetries: 3`, `retryDelay: 1000`): one initial attempt plus up to three retries with 1, 2, and 4 second delays. GraphQL schema/validation errors, HTTP 429, and authentication restrictions (HTTP 401/403 or recognized login/checkpoint text) stop that layer immediately. The collection enumerator has its own separate limit: three total attempts, with 500 ms and 1000 ms waits for ordinary failures; schema errors stop immediately, and 429/authentication errors pause instead of retrying. Individual media writes have a third policy: three total attempts with 500 ms and 1000 ms waits; 429/authentication errors bypass these retries and pause the queue.
- Pause metadata reads `retryAfter`, `retry_after`, `retryAfterSeconds`, or a `Retry-After` header (including XHR headers), interpreting numeric values as seconds and date strings as HTTP dates. `resumePaused` refuses to continue before `resumeAt`; the dialog shows the remaining-time warning. An unavailable/unparseable header leaves `resumeAt` null.
- A terminal media failure is converted to a skipped record containing account, post ID/URL, safe message, attempt count, timestamp, operation, and error category. The media worker resolves after setting status `error`; the final warning and status summary display it. A terminal enumeration error is not converted into a skipped item: it is rethrown, the dialog enters DONE and shows the API error modal, and cursor deletion is not requested.
- The worker stores resume entries in the existing `chrome.storage.local` `resumeCursor` bucket as `{ collectionToken, lastCursor, lastIndex, lastUpdateAt }`. `setResumeCursor` replaces an entry with the same token and stamps epoch seconds; `getResumeCursor` returns the matching entry or `null`; `removeResumeCursor` removes only the matching token. The bucket helper serializes access with `navigator.locks`. The page continues using the existing `setResumeCursor`, `getResumeCursor`, and `removeResumeCursor` messages and unchanged token/cursor/index fields.
- The resume index is the saved `lastIndex` plus the current attempted-download count. Filtered/skipped items do not increment that count; an item that later fails file generation does, because the increment precedes generation. Cursor updates and final deletion are invoked without awaiting the provider's message promise, so a failed/slow worker write may leave stale state or expose a completed UI before deletion is durable.
- The Instagram router selects hashtag, saved-post/collection, tagged-profile, profile-posts, profile-Reels, and combined posts/Reels adapters. Their `nextParams` and `needSavedCursor` contracts are not interchangeable: the combined profile adapter serializes both source cursors, page parameters, completion flags and deduplication keys, while Reels can serialize IDs awaiting detail lookup. The enumeration-exception boolean `nextParams` defect above remains uncorrected; browser checks are needed to establish each Instagram response's live pagination behavior.

Focused synthetic coverage for the reconstructed paths lives in [`download-error-handling.test.mjs`](./tests/download-error-handling.test.mjs), [`resume-cursor-storage.test.mjs`](./tests/resume-cursor-storage.test.mjs), and [`download-orchestration.test.mjs`](./tests/download-orchestration.test.mjs). These tests use mocked responses/storage and do not contact Instagram or change the extension runtime.

### Automated reproduction

From the extension root, with Node.js 22.16.0, run `npm test`. This runs every `tests/*.test.mjs` file, including the scope-audit, error-handling, resume-storage, settings, filename, media-file-management, and download-orchestration suites. Tests use synthetic inputs and mocked Chrome storage/messaging/timers; they do not contact Instagram or read personal browser data. Validate modified production bundles with `node --check injects/index.js` and `node --check assets/index.ts-qnr4TIc5.js`; validate the audit and regression tests with `node --check scripts/audit-renames.mjs` and `node --check tests/audit-renames.test.mjs`, `node --check tests/download-error-handling.test.mjs`, `node --check tests/download-orchestration.test.mjs`, `node --check tests/filename-generation.test.mjs`, `node --check tests/media-file-management.test.mjs`, and `node --check tests/resume-cursor-storage.test.mjs`.

Remaining ambiguities and manual checks:

- Confirm in Chrome that Day.js timestamps continue to reflect the intended local timezone around daylight-saving transitions.
- Check File System Access API permission failures, duplicate suffixes across page reloads, and Chrome download naming/conflict behavior in both picker and direct-download modes.
- A browser run against representative public Posts, Reels, Stories, Highlights, videos, and carousels is still needed to validate current Instagram metadata and script integration. Automated tests deliberately do not contact Instagram.
- In Chrome, edit and save each settings group, reopen Options and reload the extension to confirm persistence; verify the separate Save and bulk-start actions, plus individual, hotkey, audio, and bulk download paths. Test two already-open Instagram tabs to confirm the documented stale-provider behavior before considering any synchronization fix.
- In Chrome with synthetic/controlled pages where practical, verify Stop during an in-flight download, Stop with queued items on the final page, resuming after a 429/authentication pause, and persistence after a rapid close/reload. Confirm the saved-collection and profile cursor adapters resume from the intended page parameters.
- In supported Chromium versions, manually test File System Access picker invocation, cancel/denied permission results, disconnected folders, nested folder creation, existing-file collisions, large writes, and failure between `write` and `close`.
- Exercise JPEG/PNG/WebP conversion with representative images and verify decode failures, null `toBlob` results, and temporary object-URL lifetimes. Validate segmented audio/video playback/order and the existing query-range endpoint contract using authorized test media; stop if Instagram returns authentication restrictions or rate limits.
- Test FFmpeg/WASM first load, repeated merges, size-limit termination, successful cleanup, and failure during probe/mux. Confirm direct media and thumbnail messages, overwrite behavior, Blob URL downloads, and Chrome Downloads failures in the background; check that page progress/history reflects the actual outcome.

## Suggested future source boundaries

Keep the current production extension as the behavior baseline. Reconstruct in small slices, moving one entry point at a time and preserving manifest paths, storage keys, permissions, and message contracts.

| Suggested source path | Boundary |
| --- | --- |
| `src/background/index.js` | Service-worker composition and startup. |
| `src/background/messaging.js` | Runtime/external message routing and typed action contracts. |
| `src/background/storage.js` | Versioned storage buckets and persisted state; retain existing keys such as `customerDataV2`, `features`, `persistLocalStorage`, `downloadedFilesId`, and `resumeCursor`. |
| `src/background/downloads.js` | Chrome downloads, filenames, already-downloaded tracking, and resume-cursor operations. |
| `src/background/account.js` | Account login callbacks, customer records, subscription requests, and account-facing actions. Keep account transport separate from feature policy. |
| `src/background/feature-access.js` | Project feature definitions, plan/limit/trial calculation, and the message boundary used by settings and download flows. |
| `src/settings/memo-settings.js` | `app-3.0.0` settings defaults, persistence, and compatibility contract; no account or subscription requests. |
| `src/content/entry.js` and `src/content/bridge.js` | Content-script bootstrap and the isolated/page-world message boundary. |
| `src/content/instagram/module-adapter.js` | Instagram React/Relay discovery and compatibility wrappers, isolated from download logic. |
| `src/content/instagram/media-discovery.js` | Post/reel/story selection and extraction of media URLs/metadata. |
| `src/content/downloads/media-download.js` | Segment/range requests, progress, file naming, and download orchestration. |
| `src/content/downloads/ffmpeg.js` | Optional local merge flow and FFmpeg worker/core integration. |
| `src/ui/popup/` and `src/ui/options/` | Page entry points, React components, and page-specific state. |
| `src/shared/config.js`, `src/shared/messages.js`, `src/shared/storage-keys.js` | Product configuration and contracts shared across extension contexts. |
| `vendor/` or pinned package dependencies | Explicit third-party code and FFmpeg binaries, separated from first-party modules. |

Once source boundaries exist, add a pinned package manifest and lockfile, a reproducible build into a dedicated extension output directory, and focused tests around message contracts, storage compatibility, filename/resume behavior, and mocked media responses. Keep build output and source distinct. Before replacing any production bundle, compare the rebuilt extension against this baseline in Chrome; browser-level Instagram behavior still needs manual verification.

## Copy-only distribution build

The initial build deliberately performs no bundling, rewriting, or runtime transformation. Run `npm run build` to generate `dist/` from the explicit source-to-output map in `scripts/build-dist.mjs`. Each mapped source is copied byte-for-byte to the same extension-relative path. The builder checks that its output file set exactly matches the map, verifies SHA-256 parity for every mapped file, validates manifest and HTML resource references, checks known JavaScript/runtime dependencies, and asserts the current MAIN-world registration order and timing.

The map includes the current manifest, service-worker entry and chunks, popup/options assets, isolated-world loader and bridge, MAIN-world scripts and stylesheet, FFmpeg resources, icons, and all packaged locale message files. It intentionally excludes repository metadata, development dependencies, tests, documentation, and unrelated `.DS_Store` files. Adding or removing a distribution file requires a deliberate map update. The build removes stale contents only inside the root `dist/` directory; it does not clean or move files in the current extension root. `dist/` is generated and Git-ignored. Run `npm test` for the regression suite, including a build test that plants a stale file under `dist/` and verifies it is removed.

For manual validation, first run `npm run build`, then create a separate disposable Chrome profile. Open `chrome://extensions`, enable Developer mode, select **Load unpacked**, and choose this repository's `dist/` folder. Confirm the extension loads, the service worker starts, popup/options pages load, and the isolated-world and MAIN-world scripts execute in their existing order. With an authorized test account if Instagram access is required, check representative media download and FFmpeg behavior; stop if authentication restrictions or rate limits occur. Do not remove or reload the current extension from its existing profile, and do not use that profile to test `dist/`: the manifest has no explicit `key`, so a path-derived unpacked extension ID may differ, with separate browser storage. The copy-only build does not migrate or access browser storage.

This is packaging validation, not browser-level equivalence testing. The strict same-path AST audit remains unchanged and is not generalized for module extraction in this phase.

## Local download history recovery

The import button accepts the exporter's counted JSON envelope and single-column `id_json` CSV. The page reads the file locally and sends only parsed IDs and invalid-entry placeholders to the extension worker. Decimal IDs and composite decimal IDs separated by an underscore compare as strings. Leading zeros remain significant. Digits lost before export cannot be recovered. Malformed documents abort before storage access. Mixed lists skip invalid entries and report them. Duplicate counts refer to incoming entries.

The worker serializes merges with the existing bucket Web Lock, reads the latest array and commits once after validation. There is no count limit. Failed writes leave the previous value in place. Buffered downloads can still be lost if a tab closes before persistence. Other open tabs need a reload to refresh their lookup sets.

At 300,000 quoted 19-digit IDs, JSON alone takes about 6.6 MB. The manifest requests `unlimitedStorage` to lift the shared [Chrome local storage quota](https://developer.chrome.com/docs/extensions/reference/api/storage). Available disk, memory, full-array rewrites and the [64 MiB message limit](https://developer.chrome.com/docs/extensions/develop/concepts/messaging) still constrain growth. For larger collections use extension-origin IndexedDB with a unique string primary key, transactional batch inserts, batched membership queries and paged exports. Verify migration against the existing bucket before any separately authorized cleanup.

In a disposable profile import a synthetic backup twice, check the counts and Skip Downloaded behavior, then reload and compare both export formats. Repeat during downloads in two tabs and verify the union after reload.
