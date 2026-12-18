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
- JSON and CSV download history export.
- Error handling and download recovery.
- Consistent one-click download controls.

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
