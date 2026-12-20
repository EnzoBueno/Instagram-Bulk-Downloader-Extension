# Project Development Instructions

## Project objective

Maintain and gradually reconstruct the existing Chrome extension into a readable, modular and maintainable codebase.

## Development principles

- Preserve existing working functionality.
- Prefer minimal, targeted changes over complete rewrites.
- Separate formatting, refactoring, bug fixes and new features.
- Avoid modifying unrelated components.
- Preserve extension identity and storage compatibility.
- Never reset download history or user preferences without explicit approval.
- Stop requests on authentication restrictions and rate limits.
- Do not hardcode personal information or credentials.

## Testing

* Run `npm run build` to generate and validate the copy-only extension package in `dist/`. It cleans only that generated directory and leaves the current extension root untouched. `npm test` includes automated distribution-map, reference, and SHA-256 parity checks.

- Validate JavaScript syntax after every modification.
- Use mocked data for automated regression tests where possible.
- Distinguish syntax validation from functional browser testing.
- Report modified files, known limitations and remaining manual tests.
- Run `npm ci` to install the locked development dependencies and `npm test` for the Node-based regression suite. For identifier-only reconstruction, run `npm run audit -- --base <commit> [file ...]`; the audit defaults to `HEAD` and checks scope binding, newly unresolved references, and AST structure after binding identifiers are normalized. Default discovery skips bundled asset directories; explicitly name a first-party bundle such as `assets/index.ts-qnr4TIc5.js` to audit it against the same criteria. Explicit paths must exist in the baseline commit.
- Keep audit tooling independent of Chrome APIs and the browser runtime. Do not weaken its comparisons to accept a change; this is a verification aid, not a bundler or proof of runtime equivalence. Document parser/scope limitations in `ARCHITECTURE.md`.

## Git workflow

- Keep the main branch stable.
- Develop experimental changes in separate branches.
- Use descriptive commit messages.
- Do not commit personal data, browser sessions, download histories or debugging exports.