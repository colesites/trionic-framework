# Trionic

Trionic is a TypeScript-first React framework with Next-like routing, built-in server rendering, API routes, optimized React primitives, and first-class AI helpers.

## Monorepo Layout

- `packages/cli` - `trionic` command (`new`, `dev`, `build`, `start`)
- `packages/create-trionic-app` - `create-trionic-app` initializer (`bunx create-trionic-app`)
- `packages/core` - config, route scanning, dev/prod servers, SSR/build orchestration
- `packages/runtime` - client router/hydration runtime
- `packages/react` - framework React components (`Image`, `Font`, `Link`, `Script`, `Form`, `AIChat`)
- `packages/ai` - AI SDK and API handler helpers
- `packages/trionic` - app-facing facade package (`trionic/*` imports, npm package: `trionic`)
- `templates/starter-app` - runnable demo app

## Requirements

- Bun `1.3+`
- Node `18+`

## Create a New App

- `bunx create-trionic-app`
- `bunx create-trionic-app my-app`
- `bunx create-trionic-app ./`

The initializer asks for a project name when omitted, scaffolds the app, and runs `bun install` automatically.

## Monorepo Commands

1. `bun install`
2. `bun run build:all`
3. `bun run dev --filter @trionic/cli`
4. `cd templates/starter-app && bun install && bunx trionic dev`

## Notes

- Source code is TypeScript-only inside `src/` directories.
- Build artifacts are emitted into `dist/` for packages and `.trionic/` for apps.
- `trionic build` produces `.trionic/server`, `.trionic/client`, and `.trionic/manifest.json`.
- `trionic/image` supports automatic blur placeholders, responsive `srcset`, `fill`, custom loaders, static image object sources, and runtime optimization.
- For full resize/transcode (WebP/AVIF) install optional `sharp` in your app/runtime environment.

## TODO Roadmap

- Streaming SSR (`renderToPipeableStream`) and granular suspense boundaries
- Advanced server actions
- Fine-grained client/server component graph splitting
