#Important discoveries:

Several findings are worth addressing eventually, but introducing them during semantic reconstruction would make it harder to establish behavioral equivalence.

- Duplicate filename presets	(Consolidate into a shared configuration module)
- Different filename sanitizers	(Establish a consistent sanitization implementation)
- Missing timestamps produce undefined	(Introduce sensible naming fallbacks)
- Invalid dates produce Invalid Date	(Validate timestamps before formatting)
- Picker downloads append numerical suffixes	(Persist or improve collision detection)
- "Direct downloads use conflictAction: ""overwrite"""	(Prevent unintended overwriting)
- Local timezone determines filenames	(Consider configurable UTC or local time)

The overwriting behavior is particularly relevant to your naming convention, which uses the account name and publication timestamp. Two distinct files could potentially receive identical names, particularly within carousels. The picker and direct-download paths handle duplicates differently.

Defects:

- Failed initial settings retrieval. Existing preferences may be overwritten with defaults.
- Stale settings across tabs. One tab may overwrite preferences saved in another. (<- This is not actually a bad bug and it's arguably the most intuitive arrangement)
- Saving without awaiting persistence. The interface may report success before settings are actually saved.
- Unused feature-data lookup. An unrelated failure can prevent settings retrieval.
- Unknown fields lost when saving. Future configuration additions may be silently discarded.

Optional QoL improvements:
- Add concise explanatory tooltips to the variables in the Insert a Field menu, using the existing UI components where possible.
- Centralize filename presets and default settings in shared configuration modules.
- Allow users to create, rename and delete custom presets through the interface.
- Add descriptive tooltips to filename variables.
- Improve handling of missing or invalid filename metadata.
- Checking settings before each batch download requires an extra click, either add a hotkey to toggle show and hide, or make last choice persistent.

Important defects discovered:
- **High priority — manually confirmed in Chrome during Phase 4C:** Resuming an interrupted profile download can silently omit multiple entire posts. The suspected cause is pagination checkpoints advancing before the corresponding download queue finishes. Defer correction until download orchestration and resume are extracted into independent modules.
- Cancellation on the final page removes the cursor. An incomplete download may lose its recovery information.
- Incorrect continuation parameters after HTTP 429. Resuming a paused download may fail.
- Buffered download history without guaranteed persistence. Recently downloaded media may not be recorded.
- Individual download loading state not cleared after errors. The download interface can become stuck.
- Failed downloads consume filename indexes. Sequential filenames may contain gaps.
- Request-delay indicator inconsistency. Cosmetic progress display issue.

Phase 4C file/media defects recorded without fixes:
- Media and segment fetches do not check HTTP status. Segmented requests do not retry/cancel as a group, and a failed range can leave other requests in flight.
- Image decode and canvas conversion do not reject/validate every failure result; temporary object URLs expire on fixed timers rather than confirmed completion.
- FFmpeg errors skip virtual-file/listener cleanup, and its Blob-backed worker URL is not revoked.
- Picker permission state is not checked after `requestPermission`; failed writes do not explicitly close or abort the writable.
- Picker collision tracking is page-memory-only and does not check existing files; direct Chrome downloads intentionally retain `conflictAction: "overwrite"`.
- Direct media and thumbnail messages are not awaited by page callers, so download failures are not propagated before item completion is reported. A thumbnail failure in picker mode can happen after the media file has already been committed.

Redesign the resume mechanism around three independent forms of state:
- Enumeration state (Which pages have been fetched and where to continue fetching)
- Download state (Which discovered media are pending, completed, skipped or failed)
- Persistent checkpoint (Enough information to recover both states after closing Chrome or reloading Instagram)

A durable checkpoint should not advance beyond a batch unless its remaining work is either completed or safely persisted. Ideally, an unexpected interruption would cause some media to be reconsidered rather than silently omitted. Reliable duplicate detection would then prevent unnecessary repeated downloads.

Also distinguish intentionally skipped media from unexpected download failures. A collection that finished with three failed files should still provide a useful recovery option for those three files, without requiring the user to enumerate the entire profile again.

## Future architectural cleanup: legacy account infrastructure

Defer production changes until account handling, feature access, and user settings have been independently reconstructed and can be tested behind stable interfaces. The current core download workflow must remain usable without ESUIT registration, login, or subscription.

- Remove the recovered account/profile, login, subscription, payment, pricing, dashboard, and upgrade UI and handlers that are outside the intended product scope.
- Reconstruct account transport and `customerDataV2` handling separately from project feature/plan/free-trial policy. Remove automatic subscription revalidation and feature-catalog requests only after confirming no download or settings path still depends on them.
- Separate feature decisions from `app-3.0.0` user memo settings. Define account-free defaults for currently plan-checked options and preserve settings behavior, bulk/individual download behavior, history, and resume semantics.
- Keep existing `customerDataV2`, `features`, `app-3.0.0`, `persistLocalStorage`, download-history, and resume-cursor data untouched. Do not clear, migrate, or rewrite existing browser storage as part of this cleanup; obsolete keys may remain unused.
- Add synthetic mocked-runtime tests for empty, recent, stale, and forced-refresh legacy account states. Verify that account-free startup and downloads make no account-service requests and do not regress settings persistence or download/error behavior. Keep the GraphQL configuration retrieval needed for Instagram operations unchanged.