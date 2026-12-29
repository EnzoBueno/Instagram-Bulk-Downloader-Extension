# Instagram Downloader

A personal maintenance and refactoring project based on a discontinued extension.

The objective is to maintain the existing functionality while improving reliability, usability, and code maintainability through incremental development.

## Current functionality

- Individual photo, video, carousel and Reel downloads.
- Individual Stories and Highlights downloads.
- Bulk profile downloads with either Posts, Reels or both.
- Saved posts and collection downloads.
- Custom filename formatting.
- Download history and duplicate detection.
- JSON and CSV download history export and import.
- Error handling and download recovery.
- Consistent one-click download controls.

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

After updating the project, reload the extension and refresh any open Instagram tabs.

## Development roadmap

- [ ] Improve download history storage and persistence.
- [ ] Implement configurable quick-download destinations.
- [ ] Format the existing minified JavaScript.
- [ ] Document the application architecture.
- [ ] Reconstruct descriptive function and variable names.
- [ ] Separate application logic into maintainable modules.
- [ ] Introduce automated regression tests.
- [ ] Establish a reproducible build system.

## Development strategy

The project prioritizes incremental refactoring over a complete rewrite. Existing functionality should be preserved, with changes introduced and tested independently.

## Attribution

Based on ESUIT Photos Downloader for Instagram, originally developed by William Chen.

This is an unofficial personal maintenance project and is not affiliated with ESUIT, Instagram or Meta. Original components retain their respective ownership and licensing conditions.
