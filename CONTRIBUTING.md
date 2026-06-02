# Contributing to Honcho Dashboard

Thanks for your interest! This is a small, focused project — contributions are welcome as long as they align with the architecture and design direction.

## Prerequisites

- Node.js 20+ and [pnpm](https://pnpm.io/installation)
- Docker + Docker Compose v1 (for production deployment)
- A running Honcho API stack (see [Honcho](https://github.com/plastic-labs/honcho))

## Development Setup

```bash
git clone https://github.com/Prectatorium/honcho-dashboard.git
cd honcho-dashboard
pnpm install
pnpm dev    # Hot-reload dev server at localhost:5173
```

## Coding Standards

### TypeScript & Svelte 5

- **No `as any`** — extend the generated types from Honcho's OpenAPI spec instead
- **Svelte 5 runes** — use `$state`, `$derived`, `$effect`, not `let:` or `$:` syntax
- **Types** — `src/lib/api/types.ts` is auto-generated; never edit manually
- **Props** — use `interface` exports with `let { ... } = $props()` destructuring

### Architecture Patterns

- **API calls** — go through `HonchoClient` (`src/lib/api/honcho.ts`), never raw `fetch` in components
- **Auto-refresh** — use `autoRefresh()` from `src/lib/realtime.ts`, never `setInterval` directly
- **State** — module-level stores in `src/lib/stores.ts`; feature-specific stores colocated
- **Styling** — Tailwind CSS v4 with design tokens from `src/app.css`
- **Theming** — dark/light via `.dark` class on `<html>`; respect `prefers-reduced-motion`

### Build & Verify

```bash
pnpm build        # Production build → ./build/
pnpm preview      # Preview production build locally
make deploy       # Build + deploy to Docker
```

Always verify in a browser after deploying. Run Lighthouse if visual or performance changes were made.

## Pull Request Workflow

1. Fork or branch from `master`
2. Make changes with clear commit messages
3. Ensure `pnpm build` succeeds without errors
4. Open a PR with a description of what changed and why
5. Reference any related issues

## Project Layout

```
honcho-dashboard/
├── src/
│   ├── lib/
│   │   ├── api/           # API client + types
│   │   ├── components/    # Shared UI components
│   │   ├── stores.ts      # Module-level stores
│   │   └── realtime.ts    # autoRefresh() helper
│   └── routes/            # Page routes (9 total)
├── nginx/                 # nginx config template + entrypoint
├── docs/                  # Architecture documentation
└── .archive/              # Superseded development artifacts
```

## Questions?

Open an issue or refer to [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md) for the full system design.
