# Extension architecture (reconstruction notes)

This document records what can be inferred from the current unpacked extension. It is an architectural map, not a claim that the original source layout or build configuration has been recovered.

## What is available

- There are no `.map` files, `sourceMappingURL` comments, or embedded `sourcesContent` in the checked-in assets.
- The original source project, TypeScript configuration and bundler configuration have not been recovered. The tracked `src/` tree holds popup/options HTML and icons. The original runtime baseline is tagged `v1.0.0`.
- [package.json](./package.json) and [package-lock.json](./package-lock.json) now support Node development tools. The [distribution build](#copy-only-distribution-build) copies recovered assets unchanged. It cannot recreate the bundles from source.
- The recovery notes below reflect `6b8ac53` and Highlight selection changes in `eaa33d2`. See [TODO.md](./TODO.md) for pending tests and the next identifier-only reconstruction slices.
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
| `createBulkMediaDownloader`, `createCollectionDownloadPipeline`, `createIndividualDownloadActions`, `downloadCurrentPostFromShortcut`, `HighlightDownloadControls`, `generateAndSaveMedia` | Bulk and individual download callers. Bulk uses the provider's current state; direct individual and hotkey flows retrieve the persisted object through `getUIMemoSettings` and pass their relevant fields to the generator. |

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

The settings provider starts with app defaults and requests saved values asynchronously on mount. Setters update page-local React state. Explicit Save and bulk start call `saveMemoSettings`. Individual and hotkey downloads read persisted settings, so they may use older values. Date-range state and the `FetchingCountType.ALL` initializer repeat default values and can drift.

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

## Phase 4D.1 — Instagram media discovery

The following bindings in [injects/index.js](./injects/index.js) were renamed against `1925da1`. The detail loader is shared by individual actions, shortcuts, selection, tagged posts and Reel detail batches. Listing adapters and Highlights can call the normalizer directly.

| Previous | Current | Contract |
| --- | --- | --- |
| `yo` | `fetchInstagramMediaDetails` | Calls the page’s PolarisInstapi media info endpoint, reads `data.items` and maps user names. Missing items default to an empty array. Exceptions are logged locally and rethrown to the caller. |
| `wo` | `normalizeInstagramMediaList` | Requires an array, flattens converted carousel children and skips invalid records or individual conversion errors with warnings. |
| `xo` | `normalizeInstagramMediaItem` | Uses cached Polaris media types to convert an image, video or carousel. Emits `waiting` items with `createdAt` from `taken_at`. |
| `_o` | `selectMediaSourceUrl` | Prefers non-square candidates, then larger area within each shape group. Used for the main URI and video poster. |
| `bo` | `selectThumbnailUrl` | Prefers square candidates, then smaller area within each group. Used for image thumbnails and tagged previews. |

The converter sets `id` from `pk`. `isUsableMediaRecord` requires a nonempty string or finite numeric ID and a nonempty string URI. Highlight loading explicitly fills a missing `pk` from `id` first. Carousels retain child IDs and one-based positions even across skipped children. They inherit parent author fields and any parent code and timestamp. Ordinary items use index 1.

Both URL selectors sort input arrays in place. Videos require poster candidates. Empty video versions can throw during selection. Normalization can therefore drop a record before it reaches queue counters or failure reporting. The existing `po` parser supplies DASH streams. Only paired streams populate `hightestSource` (existing spelling). Original sound URL and title each take precedence over their music equivalents.

[Discovery tests](./tests/media-discovery.test.mjs) exercise the recovered functions with synthetic raw records and mocked page modules, utility helpers and DASH results. Profile adapter tests still substitute normalized records. Live response shapes, actual DASH parsing and browser integration remain separate checks.

## Phase 4D.2 — Profile pagination

This identifier-only pass uses `7eaea64` as its baseline. The page adapters in [injects/index.js](./injects/index.js) return `nextParams` for the next in-memory query and `needSavedCursor` for checkpointing. The scheduler decides when to persist that value. Public query properties and stored formats remain unchanged.

| Adapter | Pagination and recovery |
| --- | --- |
| `createProfilePostsQueryAdapter` (formerly `Do`) | `downloadProfilePostsQuery` removes a stale template `after` on the first request. A supplied resume cursor takes precedence over the previous page’s end cursor. Nonterminal pages return the next cursor. A terminal page returns its input cursor when present, so interruption before removal can replay that page. |
| `createProfileReelsQueryAdapter` (formerly `ko`) | `downloadProfileReelsQuery` accepts legacy plain cursors and structured Reels state. A listing returns IDs in `needFetchInfoIds`. Each detail step processes up to five IDs concurrently before requesting another listing. Even a terminal listing can have pending details. |
| `fetchCombinedProfileTimeline` | Processes Posts first, then Reels. Each source uses its saved page parameters when available, otherwise its cursor. Completed sources stay complete across restart. Ordinary failures block a source for the current run only. The checkpoint preserves its position and omits the temporary failure flags. |

The Reels detail step keeps successful siblings. On a restriction it retains rejected IDs followed by the unrequested tail and signals a pause. The combined adapter records discovered media keys in `seen` before the scheduler applies quantity limits or writes files. A repeated ID can therefore be suppressed even when a previous write failed. Include failed writes and count limits in recovery tests before changing this contract.

### Reels query compatibility after Phase 4D

The failed initial Reels listings reported `1675012 missing_required_variable_value`. A successful native pagination request for the same operation and document included `__relay_internal__pv__PolarisFeaturesViewCountEnabledrelayprovider`, absent from the failures. Instagram did not name the rejected variable. The initial and paginated requests also differed in other fields.

For `PolarisProfileReelsTabContentQuery_connection` only, the final provider merge in `Ze` uses the Relay value, then the original template value, then `true` as observed in the native request. Explicit `false` survives. [Orchestration tests](./tests/download-orchestration.test.mjs) cover missing and partial modules and verify the fallback stays out of Posts. Confirm the initial Reels listing and a subsequent page in Chrome before closing the report.

## Phase 4D.3 — Saved, tagged, hashtag and Story routes

The identifier-only reconstruction uses `5463784` as its baseline. In [injects/index.js](./injects/index.js), `createInstagramCollectionQueryAdapter` selects the page query and derives the collection token. An empty token disables persistent cursor updates and removal. A route can still continue in memory.

| Route and adapter | Collection token | Continuation and completion |
| --- | --- | --- |
| Saved All Posts and named collections — `createSavedQueryAdapter` (formerly `Io`) | Empty for All Posts, otherwise collection ID plus underscore and slug | A resume cursor overrides `nextParams.maxId`. The requested `max_id` is returned for replay. The next request uses `next_max_id` until `more_available` is false. |
| Profile Saved — `listSavedCollections` (formerly `jo`) and the Saved adapter | Empty | Recursively list collection pages. An All Posts-only list uses the Saved feed. Otherwise start with the second list entry and traverse the filtered collections, resetting the inner cursor on each switch. The final collection returns its terminal page. An empty or filtered-out starting entry can break this assumption. |
| Tagged profile — `createTaggedProfileQueryAdapter` (formerly `Mo`) | Profile ID plus `_tagged` | GraphQL returns a preview queue, an end cursor and a next-page flag. The requested `after` is the checkpoint. Consume one preview per call. After the last detail use the listing flag. History skips instead check the cursor and queue length, which can disagree with the flag. |
| Hashtag search — `createHashtagQueryAdapter` (formerly `Fo`) | Sanitized search text | Combine grid layouts and deduplicate by ID within a page. Carry `next_max_id` and `rank_token` in memory. Only the incoming page parameter’s `next_max_id` is offered for checkpointing. The grid’s `has_more` controls completion. |
| Story or single Highlight — `StoryReelControls`, `loadHighlightItems` | No collection checkpoint | The player hook extracts the reel ID. A numeric Highlight path overrides it for selection and download-all. A separate media hook supplies the current ID for direct download. Selection returns one terminal list. |
| Bulk Highlights — `BulkHighlightsButton` (formerly `Co`) | Empty | The Highlights root supplies reel IDs. Fetch one reel per call and return the remaining array in `nextParams.highlights`. The last successful reel ends enumeration. |

The shared `useInstagramGraphQLAdapter` (formerly `vt`) obtains the page router dispatcher and passes it with the Instagram host flag to `requestGraphQLWithRetries`. Its options parameter is unused. The tagged listing uses that wrapper. Tagged details, Saved, hashtag and reel media requests use Instagram page API modules directly. The Story player, current media and Highlights root hooks provide identifiers independently of the GraphQL wrapper.

[Collection adapter tests](./tests/collection-adapters.test.mjs) exercise routing with mocked page APIs, React and normalized data. Tagged detail rejection, including HTTP 429, is caught and returns an error-marked preview whose URI is the thumbnail. The scheduler receives no pause signal from that catch. Bulk and selection share a reel loader. Highlight requests first inspect JSON preloads in the current document. A complete linked list in the viewer store can also supply IDs for sequential detail requests. On a cache miss, the loader fetches the same-origin Highlight viewer document and reads the matching reel from its embedded connection. Ordinary Stories retain the reels media endpoint. Bulk returns the remaining IDs only after successful loading, so a retry uses the same Highlight.

## File management and media processing reconstruction

The file pipeline starts in [injects/index.js](./injects/index.js). Bulk and individual callers pass media and settings to `generateAndSaveMedia`. Preserve the existing fields `uri`, `thumbnail`, `id`, `authorName`, `isVideo`, `audioUrl`, `hightestSource` (existing spelling), `highlight` and `saveFolderPath`. Video sources can include `uri`, `segmentBase` and `codec`. The standalone music button was removed in `eaa33d2`. Bulk `AudioOnly` still uses this pipeline.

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

The injected page app schedules downloads. `DownloadDialogContainer` installs the collection query in `fetchQueryRef`. The worker handles Chrome Downloads, history and resume storage. The initial reconstruction renamed identifiers. Later recovery changes altered checkpoint timing and profile error handling.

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
| `createIndividualDownloadActions`, `downloadCurrentPostFromShortcut`, `SelectMediaDownloadDialog`, `HighlightDownloadControls` | Coordinate post-level, hotkey/context-menu, selected-media, and Highlight workflows. These are separate sequential paths; they do not all use the collection queue or its progress/history bookkeeping. |

### Bulk lifecycle and state transitions

1. `DownloadDialogContainer` installs a `fetchQueryRef` when opened for a collection or selection flow. `DownloadLifecycleProvider` starts with stop set, step `OPTIONS`, empty media, zero counters, and an unset resume payload. Closing resets lifecycle refs and the in-page duplicate filename map.
2. The bulk start handler initiates a settings save without awaiting it, clears skipped errors, pause state and the stop flag, enters `DOWNLOADING` and calls `startFetchAndDownload`. Resume checks entitlement and the directory picker, copies the saved cursor to `resumeDownloadPayload` and continues from its cursor/index.
3. Each collection page is fetched serially. The query receives the unchanged `isSkipDownloadedFile` config and history lookup/append methods. Quantity limiting and validation occur before media are added to `photosArrRef`; each accepted page increments `totalMediaFound`.
4. `processMediaBatch` bounds parallel workers by `concurrentDownloads`. Bulk uses the picker path. Each attempted generation increments `downloadCountRef` before writing, including retries. History/type skips consume no index. Successful items become `done` and queue a history append. `processedCountRef` also includes `skip` and terminal `error` items.
5. A media restriction pauses the batch with waiting items in memory. After a normal batch or a resumed media batch the pipeline checks Stop, then awaits any requested cursor update. The provider returns the worker message promise unless the token is empty or the cursor matches the original resume payload. The queue does not wait for throttled history persistence.
6. A page carrying `pauseError` pauses enumeration after batch processing and checkpoint handling. Otherwise, if more pages remain, the pipeline applies pacing and configured delay unless waiting is bypassed, checks Stop and continues with `nextParams`.
7. On a terminal page, `finishEnumeration` throws for an incomplete combined profile. Otherwise it marks scanning complete, waits two seconds and awaits cursor removal. A run can reach this point with failed media or skipped Reel details. The dialog reports these separately.
8. Individual, shortcut and selection paths use separate control flow. The shortcut releases its lock in `finally`. Individual failures can leave the loading flag set. Highlight selection uses `loadHighlightItems` and passes the selected reel’s folder metadata with its media. The dialog handles empty, failed and timed-out loads and ignores late results. See [Highlight tests](./tests/highlight-selection.test.mjs).

The history messages are `getDownloadedFilesId`, `appendDownloadedFilesId`, `importDownloadedFilesId` and `clearDownloadedFilesId`. Direct downloads use `downloadFileByUri`. See [history recovery](#local-download-history-recovery) for merge behavior.

### Recovery evidence

The Phase 4C Chrome report described whole posts missing after an interrupted profile run. Early checkpoint advancement was a suspected cause. The following changes landed in `6b8ac53`. **The original end-to-end symptom still needs a restart test in Chrome.**

| Earlier behavior | Current behavior | Evidence and limits |
| --- | --- | --- |
| Cursor advanced before the batch drained, and updates could return before the worker replied | Normal and resumed media batches now precede cursor updates. Set and final removal are awaited when issued. | Code inspection of `startFetchAndDownload`, `resumePaused`, `ResumeCursorProvider` and `finishEnumeration`. Delayed and failed worker replies need integration coverage. |
| Stop with queued final-page items could remove recovery state | If the stop flag is set after the batch, the pipeline exits before updating or deleting the cursor. Already running writes may finish. | The final-page cancellation test verifies no scan completion or removal call. It does not seed a prior record or restart the page. A first-page stop may have no checkpoint. |
| A thrown restriction lost pagination parameters | Non-Saved routes retain the supplied parameters. Paths containing `/saved/` still store `true`. | Combined profile tests cover same-page continuation. The Saved authentication test deliberately asserts the remaining defect. |
| A failed profile source could appear complete | Missing connections, listing errors and stalled pagination surface as failures. Combined mode can finish the independent source and retain the failed source’s continuation. | Synthetic tests cover Posts transport errors, Reels schema errors, unknown pages, deduplication and stalled cursors. |
| One failed Reel detail could disrupt its siblings | Successful siblings survive. Ordinary failures are reported by ID. A restriction retains rejected IDs and the unrequested tail. | Tests cover in-memory retry and terminal listing behavior. Ordinary failed details have no durable retry list. |
| Tagged detail restrictions could become thumbnail candidates | Tagged detail restrictions now set pause state and retain the rejected preview plus queued siblings. Ordinary failures return no media candidate and are recorded as metadata failures. | Synthetic adapter and scheduler tests cover 401, 403 and 429 and verify no rejected file or history entry. |
| Appending above 300,000 stored IDs could clear the array | The worker merges under a lock without the count reset. | [History tests](./tests/download-history.test.mjs) exercise 300,001 IDs, overlapping writes and replay. Buffered IDs can still be lost before reaching the worker. |

[Pipeline tests](./tests/download-orchestration.test.mjs) use the production profile cursor readers. Restart cases pass a captured cursor string to fresh adapter and scheduler contexts. They cover pending Reel IDs, restricted details and duplicate suppression across sources. The harness records cursor calls in memory and mocks writes. [Cursor tests](./tests/resume-cursor-storage.test.mjs) exercise the provider and worker separately. Recovery from actual persisted state after termination remains among the [planned interruption tests](./TODO.md#missing-recovery-regression-scenarios).

### Error, retry and resume contracts

- GraphQL transport allows one initial attempt plus three retries at 1, 2 and 4 seconds. The scheduler allows three total attempts with 500 and 1000 ms delays for ordinary thrown enumeration or media failures. Schema errors bypass enumeration retries. Recognized authentication and rate-limit errors stop GraphQL retries and pause enumeration. The media worker pauses on thrown HTTP 429 or authentication errors. Unchecked HTTP responses in the file pipeline may never throw.
- Pause metadata reads `retryAfter`, `retry_after`, `retryAfterSeconds`, or a `Retry-After` header (including XHR headers), interpreting numeric values as seconds and date strings as HTTP dates. `resumePaused` refuses to continue before `resumeAt`; the dialog shows the remaining-time warning. An unavailable/unparseable header leaves `resumeAt` null.
- Exhausted media attempts yield an error record and resolve the worker. A terminal thrown enumeration failure reaches the dialog without normal cursor removal. Combined mode catches ordinary per-source failures internally and blocks that source for the current run only.
- The worker stores `{ collectionToken, lastCursor, lastIndex, lastUpdateAt }` in `resumeCursor` under a Web Lock. `setResumeCursor` replaces by token and stamps epoch seconds, `getResumeCursor` returns a match or null, and `removeResumeCursor` removes only that token. The index adds attempts to the original saved offset. Failed attempts can leave gaps.
- Profile selection uses a profile ID plus `posts`, `reels` or `both`. Saved All Posts and the profile Saved tab supply empty tokens, so the provider skips updates and removal. A late provider read has no stale-response guard.
- Posts use a plain cursor. `esuit-profile-reels:` wraps JSON listing state with pending detail IDs. `esuit-profile-both:` stores source cursors, next parameters, completion flags and seen keys. The seen list grows with the collection and represents discovery, not successful writes. Invalid prefixed profile cursors trigger removal and restart. Other adapters can save the current page’s input cursor, so replay is possible.
- In-memory pause data, the media queue and throttled history are independent of the checkpoint. A reload loses page-local state. The provider does not serialize waiting files or failed IDs.

### Automated reproduction

Run `npm ci`, `npm test` and `npm run build` from the root. The suites cover rename auditing, distribution, filenames, preferences, orchestration, error handling, cursor storage, history, media discovery and processing, Highlight selection and outbound privacy. Tests use synthetic data and local fixtures. The build test regenerates `dist/` and the audit tests create temporary Git repositories.

Run `node --check <file>` for every changed JavaScript file. For identifier-only work, also follow the [rename audit](#identifier-renaming-audit-tooling). Tests that extract bundle sections by source markers may need corresponding marker updates. Keep their behavior assertions intact during renaming.

Remaining ambiguities and manual checks:

- Confirm in Chrome that Day.js timestamps continue to reflect the intended local timezone around daylight-saving transitions.
- Check File System Access API permission failures, duplicate suffixes across page reloads, and Chrome download naming/conflict behavior in both picker and direct-download modes.
- A browser run against representative public Posts, Reels, Stories, Highlights, videos, and carousels is still needed to validate current Instagram metadata and script integration. Automated tests deliberately do not contact Instagram.
- In Chrome, save each settings group, reopen Options and reload to check persistence. Exercise Save and bulk start, individual and shortcut downloads, bulk audio-only processing and two open tabs. Check Highlight selection, folder naming, empty results and dialog closure during loading.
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

### Phase 4E background reconstruction

The worker now has descriptive bindings for account, feature and download messaging clients, plus named storage-bucket, Web Lock and bucket-read helpers. These are identifier-only reconstruction changes: the runtime bundle and message contracts are unchanged. Synthetic tests cover success/error acknowledgements and lock-backed history/cursor storage. Chrome verification is still needed for tab removal, callback interruption and worker restart behavior.

### Phase 4F account and feature reconstruction

The worker now separates descriptive account handlers and account-messaging bridges from feature-policy handlers and persisted memo settings. Account and feature references retain `customerDataV2`, `features`, and `app-3.0.0`. Synthetic tests cover empty customer state, forced refresh and feature-setting initialization; Chrome checks remain for stale/recent startup, popup flows and account-free downloads.

Introduce source compilation one entry point at a time. Keep untouched runtime assets on the existing copy path and pin newly introduced dependencies. Before replacing a production bundle, compare the rebuilt extension against the baseline in a disposable Chrome profile.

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
