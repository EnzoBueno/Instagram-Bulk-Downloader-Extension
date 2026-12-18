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

Filename generation is implemented in the page-world app bundle, [`injects/index.js`](./injects/index.js), and is not shared with [`assets/index-C1oC9I1t.js`](./assets/index-C1oC9I1t.js). The background bundle, [`assets/index.ts-qnr4TIc5.js`](./assets/index.ts-qnr4TIc5.js), separately defines the default templates and sanitizes the product-folder segment before calling Chrome Downloads. The defaults are duplicated across the app and background configuration; preserve both copies and the `filenameFormats` setting when changing them.

| Reconstructed identifier | Responsibility and dependencies |
| --- | --- |
| `filenameTagPrefix`, `filenameTagSuffix`, `filenameFields`, `filenameTemplatePresets` | Define `-**field**-` syntax, the supported placeholder metadata, and the eight built-in presets. The field table is also passed to the naming-rule UI. |
| `normalizeFilenameRule`, `renderFilenameTemplate`, `stripFilenameControlCharacters` | Normalize editor input and substitute field values. Date/time placeholders use the app's Day.js binding (`s.unix(...).format(...)`) in local time. |
| `getFileExtensionFromUrl`, `getBasenameFromUrl`, `padNumberWithLeadingZeroes`, `removeFileExtension` | Extract URL path parts and format names/indexes. `original name` uses the final URL pathname component without its last extension. |
| `sanitizeFilename`, `sanitizeFolderName` | Apply filesystem-compatible cleanup to generated names and folder segments. The rules remove disallowed symbols/characters, dot-only and reserved Windows names, collapse whitespace, truncate to 255 UTF-16 code units, remove tildes/double dots, and trim; folder names also lose leading/trailing dots. |
| `generateAndSaveMedia` | Main app-side generator called by the regular download flow and additional media workflows. It uses media metadata, `filenameFormats`, optional feature-limited setting values, selected image format, audio/video state, and folder preferences. |
| `resolveMediaFolderSegments`, `getInstagramCollectionFolderSegments` | Resolve author/custom folders and Story/Highlight/collection destinations. Stories and Highlights affect folders, not the filename template itself. |
| `saveMediaBlob`, `getSelectedDownloadDirectoryHandle`, `getOrCreateDirectoryHandle` | Picker path using `window.showDirectoryPicker`, file/directory handles, writable files, and `__esuitFetch`. Picker duplicates use `window.downloadedFilenameCountMap`, appending `.1`, `.2`, etc. before the final extension; the existing reset helper clears that map. |
| `registerDownloadFileByUriHandler`, `sanitizeFilenameSegment`, `sanitizeFolderNameSegment` | Background message handler for `downloadFileByUri`. It prepends the sanitized product folder and invokes `chrome.downloads.download` with `conflictAction: "overwrite"`. Direct downloads do not use the picker duplicate counter. |

Supported placeholders are `user display name`, `index`, `date`, `time`, `timestamp`, `short code`, `file id`, `username code`, `original name`, `0index`, `00index`, `000index`, `date us`, `years`, `months`, `days`, `hours`, `minutes`, `seconds`, `audio title`, and `file no`. Date/time values use `createdAt` as Unix seconds; `date us` is formatted with slashes before the general filename sanitizer removes them. Missing timestamp metadata currently yields the string `"undefined"` for timestamp-based values, and invalid dates format as `"Invalid Date"`. The generated extension comes from the media URL's final pathname segment; audio-only output uses `.m4a`, and converted images replace the original extension with the selected format.

The app and background retain the existing `filenameFormats` configuration field, `filenameRule` feature key, `downloadFileByUri` message, and `window.downloadedFilenameCountMap`. Automated coverage lives in [`tests/filename-generation.test.mjs`](./tests/filename-generation.test.mjs); it uses synthetic metadata, mocked storage/download APIs and local timestamp formatting, with no Instagram requests or personal download history.

Filename preferences are persisted by the background `setUIMemoSettings`/`getUIMemoSettings` handlers. Bulk processing also passes the rule through `getFeatureLimitProcessTimeValue`; when `filenameRule.needUpgrade` is true and the current index exceeds its limit, that helper intentionally returns the feature's default memo value instead of the saved custom rule. This changes only the effective rule used for that download, not the stored preference. Individual memo-based downloads pass the retrieved `filenameFormats` directly and do not use that limiter callback.

The settings editor reports changes through `setFilenameFormats`, which normalizes the rule before updating provider state. Saving and download initiation persist the provider's current `filenameFormats`; keep this edit-to-state-to-save path synchronized when renaming the normalizer.

Remaining ambiguities and manual checks:

- Confirm in Chrome that Day.js timestamps continue to reflect the intended local timezone around daylight-saving transitions.
- Check File System Access API permission failures, duplicate suffixes across page reloads, and Chrome download naming/conflict behavior in both picker and direct-download modes.
- A browser run against representative public Posts, Reels, Stories, Highlights, videos, and carousels is still needed to validate current Instagram metadata and script integration. Automated tests deliberately do not contact Instagram.

## Suggested future source boundaries

Keep the current production extension as the behavior baseline. Reconstruct in small slices, moving one entry point at a time and preserving manifest paths, storage keys, permissions, and message contracts.

| Suggested source path | Boundary |
| --- | --- |
| `src/background/index.js` | Service-worker composition and startup. |
| `src/background/messaging.js` | Runtime/external message routing and typed action contracts. |
| `src/background/storage.js` | Versioned storage buckets and persisted state; retain existing keys such as `customerDataV2`, `features`, `persistLocalStorage`, `downloadedFilesId`, and `resumeCursor`. |
| `src/background/downloads.js` | Chrome downloads, filenames, already-downloaded tracking, and resume-cursor operations. |
| `src/background/account.js` | Subscription, feature access, and account-facing actions currently coupled to the shared SDK. |
| `src/content/entry.js` and `src/content/bridge.js` | Content-script bootstrap and the isolated/page-world message boundary. |
| `src/content/instagram/module-adapter.js` | Instagram React/Relay discovery and compatibility wrappers, isolated from download logic. |
| `src/content/instagram/media-discovery.js` | Post/reel/story selection and extraction of media URLs/metadata. |
| `src/content/downloads/media-download.js` | Segment/range requests, progress, file naming, and download orchestration. |
| `src/content/downloads/ffmpeg.js` | Optional local merge flow and FFmpeg worker/core integration. |
| `src/ui/popup/` and `src/ui/options/` | Page entry points, React components, and page-specific state. |
| `src/shared/config.js`, `src/shared/messages.js`, `src/shared/storage-keys.js` | Product configuration and contracts shared across extension contexts. |
| `vendor/` or pinned package dependencies | Explicit third-party code and FFmpeg binaries, separated from first-party modules. |

Once source boundaries exist, add a pinned package manifest and lockfile, a reproducible build into a dedicated extension output directory, and focused tests around message contracts, storage compatibility, filename/resume behavior, and mocked media responses. Keep build output and source distinct. Before replacing any production bundle, compare the rebuilt extension against this baseline in Chrome; browser-level Instagram behavior still needs manual verification.
