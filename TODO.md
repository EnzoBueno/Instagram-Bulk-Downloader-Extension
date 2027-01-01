# Development backlog

Use [recovery evidence](./ARCHITECTURE.md#recovery-evidence) for the status of earlier reports. The scenarios below are planned checks. Keep identifier changes, extraction, behavior fixes and new features separate.

## Download integrity

**First follow-up after Phase 4D.3.** Tagged detail failures can expose a thumbnail as a download candidate and swallow authentication or rate-limit errors. Propagate restrictions to the scheduler, retain the affected preview for explicit resume and verify that no file or history entry is produced for it. Test 401, 403 and 429 with queued siblings. Keep ordinary detail failures distinguishable from intentional skips.

**Other adapter risks.** Verify Highlight selection and multi-reel bulk downloads in Chrome, including folder names and a resumed request. Exercise empty Saved lists and a filtered-out first named collection. Verify tagged history skips on terminal cursors and hashtag replay without a rank token. See the [route contracts](./ARCHITECTURE.md#phase-4d3--saved-tagged-hashtag-and-story-routes).

1. **Verify the historical whole-post omission.** Chrome reproduced missing posts after interruption before `6b8ac53`. The suspected ordering has changed. Keep this open until a restart test accounts for every expected media ID, including carousel children.
2. **Stop on restricted responses.** Ordinary media and segment fetches can consume HTTP error bodies as bytes. Validate status before decoding or writing, propagate authentication and rate-limit errors through probes and merge fallback, and stop scheduling requests. Coordinate cancellation of outstanding segments.
3. **Preserve exact Saved pagination state.** A thrown restriction on a `/saved/` route still substitutes `true` for the continuation. The existing test records this bug. Change its expectation with the fix. Define recovery for Saved All Posts and the profile Saved tab, which lack a collection token.
4. **Recover failed work.** Keep enumeration position, item outcomes and persistent recovery state separate. Advance a durable checkpoint only when remaining work is complete or durably recoverable. Distinguish intentional skips, metadata failures, media failures and thumbnail failures. Support retrying failed IDs without rescanning a profile.
5. **Verify file outcomes.** Direct callers currently return before Chrome accepts the request. Track acceptance, completion and interruption separately. For picker writes, check permission results and abort failed writes. Account for a committed main file if its thumbnail fails.
6. **Protect existing files.** Direct downloads request overwrite. Picker suffixes only track names in memory. Design a global collision preference with Replace, Rename and Skip, including existing destination files, repeated runs and simultaneous same-name writes. Decide how each outcome affects history and progress before changing defaults.
7. **Close history persistence gaps.** A throttled append can outlive the tab. Reconcile committed files with pending or failed history writes and stale tab lookups. Benchmark full-array rewrites and growing combined-profile cursors before considering IndexedDB. Preserve existing data and require separate authorization for migration.

## Missing recovery regression scenarios

The [pipeline tests](./tests/download-orchestration.test.mjs) now replay captured strings through production profile cursor readers in fresh contexts. Next, connect the [cursor provider and worker](./tests/resume-cursor-storage.test.mjs) and [history](./tests/download-history.test.mjs) to a shared fake persistent store. Use controllable promises and restart from that store alone. Record exact requested cursors, file IDs, attempts, history and persisted state.

| Scenario | What to check |
| --- | --- |
| Stop or reload before the first checkpoint, mid-page and on the last page | Run Posts, Reels and both with concurrency 1 and greater than 1. Include a carousel and shared Posts/Reels IDs. Seed a prior checkpoint where applicable. Restart from storage alone and compare against an uninterrupted run. No unexplained missing IDs. |
| Slow or rejected checkpoint set or removal | Block a file close, then block the worker reply. Assert no early cursor advance, next query or successful finish. Inject write failure and verify the previous checkpoint remains usable. Check Stop during the final delay. |
| Restriction during enumeration or a concurrent media batch | Mock 401, 403 and 429 on later pages, including Saved. Verify no automatic continuation, respect Retry-After and resume explicitly with the same page or pending IDs. Repeat after reload and when a page pause coincides with a media pause. |
| Partial failure at end of scan | Exhaust retries on one item, fail a Reel detail and fail a thumbnail after the main file closes. Compare intentional skips with failures. Characterize current cursor deletion before implementing durable retry. |
| History lag or worker restart | Interrupt between file close, history append and checkpoint commit. Test Skip Downloaded on and off, overlapping imports and two tabs. Count duplicates separately from omissions. |
| Stale or incompatible state | Exercise malformed prefixed cursors, old plain cursors, delayed provider reads after route changes, empty tokens and switching Posts/Reels/both. Verify unrelated records are unaffected. |
| Quantity and naming boundaries | Stop at a count or date limit inside a page. Check remaining IDs, resume indexes, retries, folder choices and collisions after restart. |

For Chrome verification use a disposable profile and an authorized, stable test collection. Compare expected IDs with actual files, history and the final summary after Stop, tab reload and browser restart. Record the revision and interruption point. Stop on real authentication or rate-limit responses. Keep private exports out of Git.

## Next semantic reconstruction targets

Work in [injects/index.js](./injects/index.js) unless otherwise indicated. Names below identify current bindings. Verify scope before renaming. Preserve public properties, serialized fields, route selection and request timing.

1. **Phase 4D.1 — Media discovery (complete).** [Discovery tests](./tests/media-discovery.test.mjs) cover raw responses, IDs, candidate selection, audio metadata, child order and author fields. Follow up during recovery testing on records dropped before queue accounting.
2. **Phase 4D.2 — Profile pagination (complete).** Reconstructed Posts, Reels and combined-source bindings. Synthetic tests cover plain and structured cursors, malformed checkpoints, pending details and cross-source deduplication after simulated restart. Verify real interruption and storage behavior separately.
3. **Phase 4D.3 — Remaining adapters (complete).** Reconstructed Saved, tagged, hashtag, Story and Highlight discovery and the shared GraphQL wrapper. [Synthetic adapter tests](./tests/collection-adapters.test.mjs) cover pagination, selection and known failure behavior. Check live route hooks and folder naming separately in Chrome.
4. **Phase 4E — Background services (complete).** Reconstructed the worker's account, feature and download messaging bindings plus storage lock/read helpers. Synthetic tests cover internal success/error acknowledgements and existing history/cursor locking. Browser-level tab/callback interruption checks remain for Chrome verification.
5. **Phase 4F — Account and feature access (complete).** Reconstructed account transport, customer persistence, feature policy, persisted-storage and account-messaging bindings. Synthetic coverage includes empty account state and forced refresh; stale/recent startup, popup and download browser checks remain.

For each slice, run the [strict rename audit](./ARCHITECTURE.md#identifier-renaming-audit-tooling) and regression suite. Keep source extraction and the transition from copy-only packaging in separate changes. Start extraction with tested pure helpers, then isolate orchestration and resume before a broader recovery redesign.

## Other reliability work

- **Settings** — Guard failed or pending initialization, remove the unused feature lookup after checking side effects, await saves and preserve unknown fields. Decide how to handle competing saves while allowing independent tab edits.
- **Media processing** — Reject decode and null canvas results, tie object URL release to consumption and clean up FFmpeg files, listeners and worker URLs on failure.
- **UI and progress** — Clear individual loading state on errors. Review index gaps after retries and the missing one-second delay indicator.
- **Naming** — Consolidate duplicated presets and defaults after extraction. Compare sanitizers before unifying them. Define fallbacks for missing metadata, invalid dates and timestamps.

## Deferred product work

- Offer configurable quick-download destinations, editable custom presets, field tooltips, local or UTC timestamps and a persistent or keyboard-accessible batch settings toggle.
- After Phase 4F, define account-free behavior for plan-checked options. Remove legacy account, login, payment, pricing, subscription, dashboard and upgrade UI and handlers. Verify account-free startup and downloads make no account-service or feature-catalog requests. Preserve GraphQL configuration retrieval.
- Leave `customerDataV2`, `features`, `app-3.0.0`, `persistLocalStorage`, `downloadedFilesId` and `resumeCursor` intact during account cleanup. Verify bulk and individual downloads, preferences, history, resume and error handling independently.
