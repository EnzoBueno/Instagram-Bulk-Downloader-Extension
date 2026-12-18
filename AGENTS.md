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

- Validate JavaScript syntax after every modification.
- Use mocked data for automated regression tests where possible.
- Distinguish syntax validation from functional browser testing.
- Report modified files, known limitations and remaining manual tests.

## Git workflow

- Keep the main branch stable.
- Develop experimental changes in separate branches.
- Use descriptive commit messages.
- Do not commit personal data, browser sessions, download histories or debugging exports.