# Contributing

Thanks for helping improve Sleep Debt PWA.

## Local workflow

1. Fork or clone the repository.
2. Open `index.html` directly, or serve the folder with any static file server.
3. Run `npm test`.
4. Run syntax checks:

```sh
node --check app.js
node --check sleep.js
node --check sw.js
node --check tests/smoke.test.js
```

## Guidelines

- Keep the app zero-build: plain HTML, CSS, and JavaScript only.
- Keep health language non-diagnostic and practical.
- Add or update tests for time math, imports, exports, and PWA behavior.
- Prefer accessible form controls and responsive layouts.
- Do not commit private sleep data, tokens, generated caches, or `node_modules`.

## Pull requests

Please include:

- A short summary of the user-facing change.
- Test results.
- Any limitation or data migration note.
