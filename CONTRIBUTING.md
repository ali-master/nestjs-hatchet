# Contributing

Use Node.js 22.12 or newer and npm. Keep the public API in `lib/index.ts`, test utilities in `lib/testing`, and consumer examples in `sample/src`. The sample resolves the package by its own name, so build it before type-checking the sample.

```sh
npm ci
npm run build
npm run typecheck
npm run lint
npm test
npm run format
npm pack --dry-run
```

Vitest runs the offline suite by default. Keep new integration tests independent of developer credentials. Use `npm run test:local` for Full or `npm run test:lite` for Lite with [Docker Compose](docs/local-development.md).

Run `npm run test:labs` for [isolated engine and Labs coverage](docs/cloud-testing.md). Keep Cloud tokens and deployment tests out of untrusted pull requests.

The CI matrix covers NestJS 11 and 12 on Node.js 22, 24 and 26. Use conventional commits. Husky runs lint-staged and commitlint. Review the packed file list and run the live suite against a disposable tenant before releasing. Configure an authorized npm scope and GitHub remote before running release-it.
