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

Optional QoL improvements:
- Add concise explanatory tooltips to the variables in the Insert a Field menu, using the existing UI components where possible.
- Centralize filename presets and default settings in shared configuration modules.
- Allow users to create, rename and delete custom presets through the interface.
- Add descriptive tooltips to filename variables.
- Improve handling of missing or invalid filename metadata.