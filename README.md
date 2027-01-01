# Instagram Bulk Downloader Extension

Chrome extension (Manifest V3) that enables bulk downloading of posts, Reels, Stories, Highlights and saved collections from Instagram, with custom filenames, download history, duplicate detection and error recovery.

## Current functionality

- Individual photo, video, carousel and Reel downloads.
- Individual Stories and Highlights downloads.
- Bulk profile downloads with either Posts, Reels or both.
- Saved posts and collection downloads.
- Custom filename formatting.
- Download history and duplicate detection.
- Local JSON and CSV history export and merge import.
- Retry, pause and collection resume support with [known recovery limits](./TODO.md#download-integrity).
- Consistent one-click download controls.

## Technical highlights

- Manifest V3 service worker with content script injection into Instagram’s page context
- Client-side media processing (including FFmpeg for audio/video merging)
- Download orchestration with concurrency limits, retries, pause/resume on rate limits and history tracking
- Custom filename templating with sanitization and metadata placeholders
- JSON/CSV export-import of download history
- Incremental refactoring focused on reliability and maintainability

## Account-free use, external services, and diagnostics

The intended downloader workflow is install-and-use: downloading supported Instagram media does not require ESUIT account registration, login, or a subscription. The recovered bundles still contain legacy login, account, subscription, and plan-based feature UI; those screens and handlers are not prerequisites for using the core downloader. Some optional settings still pass through the recovered plan and free-trial checks.

Instagram requests and media downloads use Instagram and its media hosts. Live Instagram operations also retrieve GraphQL operation configuration from ESUIT-hosted endpoints, with a fallback endpoint. This is the remaining ESUIT service dependency for ordinary account-free use.

Legacy account and subscription code is still reachable. With empty extension storage, mocked startup and download-feature flows made no subscription-service requests. If old `customerDataV2` account data is present, stale account records can trigger automatic revalidation (including a request token derived from the saved UID) during popup or Instagram feature initialization and some download feature flows. The legacy popup can also request ESUIT feature-catalog data when a non-premium account is present, and the options page loads an ESUIT logo image. Login, pricing, and dashboard pages are opened only by their legacy UI actions. These services are not required by a fresh account-free installation, but may be contacted when legacy account data or UI is used.

The extension does not send automatic error reports or load recommended-extension catalogs, statistics, or promotional images. Error handling remains local: diagnostics are written to the browser console and Instagram page storage, and users can choose to download a diagnostic JSON file from the error dialog. That export is not sent automatically.

## Installation

1. Clone or download this repository.
2. Open Google Chrome.
3. Navigate to `chrome://extensions/`.
4. Enable Developer Mode.
5. Select Load unpacked.
6. Select the directory containing `manifest.json`.

For updates, keep the same unpacked directory and Chrome profile to preserve access to existing preferences and history. Reload the extension and refresh open Instagram tabs after downloads finish.

## Development status

The unpacked extension remains the runtime baseline. First-party bundles have been formatted and key identifiers reconstructed for filenames, preferences, download scheduling, retries, resume and file processing. Recent changes improved profile enumeration, history recovery and Highlight selection. Bulk audio-only processing remains available in the code after removal of the standalone music button.

Media discovery and pagination now have descriptive names and synthetic regression coverage across profiles, Saved collections, tagged posts, hashtags, Stories and Highlights. Background messaging, storage, account and feature-access helpers in the worker also have descriptive bindings and synthetic coverage. Source extraction and a build that compiles those modules are still ahead. See the [architecture map](./ARCHITECTURE.md) and [prioritized backlog](./TODO.md).

## Development checks

Run from the repository root with Node.js and npm. If PowerShell blocks `npm.ps1`, use `npm.cmd` for these commands.

```sh
npm ci
npm test
npm run build
```

The tests use synthetic data and mocked browser APIs. Both the build test and the copy-only build replace generated `dist/` contents. The build checks the distribution map, references, script registration and byte parity. It copies the recovered runtime without compiling it.

For identifier-only changes, also run `npm run audit -- --base HEAD injects/index.js` before committing, adjusting the baseline and paths to match the work. See [audit limits](./ARCHITECTURE.md#identifier-renaming-audit-tooling).

Test `dist/` in a separate disposable Chrome profile. Loading from another path can change the unpacked extension ID and isolate its storage. Keep the existing installation and its profile in place. Follow the [browser checks](./ARCHITECTURE.md#automated-reproduction) and stop on authentication restrictions or rate limits.

## Attribution

Based on ESUIT Photos Downloader for Instagram, originally developed by William Chen.

This is an unofficial personal maintenance project and is not affiliated with ESUIT, Instagram or Meta. Original components retain their respective ownership and licensing conditions.
