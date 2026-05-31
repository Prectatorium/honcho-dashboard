# Honcho Dashboard

SvelteKit SPA dashboard for the [Honcho](https://github.com/plastic-labs/honcho) AI memory platform. Provides visibility into peers, sessions, message history, deriver queue status, and API health.

**Stack:** SvelteKit 2.61 (Svelte 5 runes) + TypeScript + Tailwind CSS v4 + Vite 8 + nginx + Docker

**Status:** ✅ Deployed and running at `http://localhost:3000`

---

## Quick Start

### Prerequisites

- Node.js 20+ and pnpm
- Docker + Docker Compose (for production deployment)
- Running Honcho API instance

### Development

```bash
cd ~/honcho-dashboard
pnpm install
pnpm dev        # Vite dev server at localhost:5173 with API proxy
```

### Production Build

```bash
pnpm build      # Production build → ./build/
pnpm preview    # Preview production build locally
```

Or use `make`:

```bash
make build      # Build SvelteKit output
make deploy    # Build + nginx reload (for code/nginx changes)
make rebuild   # Build + full container restart (rare)
```

### Docker Deployment

The dashboard runs as a bind-mounted nginx container alongside the Honcho stack. Build artifacts and nginx config are mounted from the host — no image rebuild needed for dashboard updates.

```bash
# After code changes:
cd ~/honcho-dashboard && make deploy

# Full stack restart (preserves data volumes):
cd ~/honcho-deploy && docker-compose down && docker-compose up -d
```

The dashboard survives `docker-compose down/up` cycles without manual redeploy because `build/` and `nginx/default.conf` are bind-mounted from the host.

---

## Project Structure

```
src/
├── lib/
│   ├── api/
│   │   ├── types.ts          # Auto-generated from OpenAPI spec (do not edit)
│   │   ├── honcho.ts         # HonchoClient class — typed API wrapper
│   │   └── honcho.test.ts    # Unit tests
│   ├── stores.ts             # Global Svelte stores (workspace, peers, sessions, theme)
│   ├── realtime.ts           # autoRefresh helper with error backoff
│   └── components/
│       └── Sidebar.svelte    # Navigation sidebar with theme/motion toggles
├── routes/
│   ├── +layout.svelte        # Root layout (sidebar + error banner)
│   ├── +page.svelte          # Dashboard overview (stats + recent sessions)
│   ├── peers/
│   │   ├── +page.svelte      # Peer list (search, copy ID, delete)
│   │   └── [peerId]/+page.svelte  # Peer detail (info, card, representation)
│   ├── sessions/
│   │   ├── +page.svelte      # Session list (search, sort)
│   │   └── [sessionId]/+page.svelte  # Session detail (message timeline, add message)
│   ├── chat/+page.svelte     # Dialectic chat (peer selector, reasoning levels)
│   ├── search/+page.svelte   # Semantic search with term highlighting
│   ├── monitoring/+page.svelte  # Queue status + API health (auto-refresh 15s)
│   └── logs/+page.svelte     # Live log tail (SSE streams from log-sidecar)
├── app.css                   # Tailwind CSS + design tokens (dark/light)
└── app.html                  # HTML shell (Inter font, <html> class for dark mode)

nginx/
└── default.conf              # nginx config: SPA routing + API proxy + log-sidecar

scripts/
└── fix-build.js              # RETIRED — SvelteKit 2.61 fixed the upstream issue
```

---

## API Proxy

All API calls go through nginx at `/api/*`:

| Browser Request | → nginx rewrites to | → Backend |
|----------------|---------------------|-----------|
| `/api/v3/workspaces/list` | `/v3/workspaces/list` | `http://api:8000` |
| `/api/v3/workspaces/{id}/peers/list` | `/v3/workspaces/{id}/peers/list` | `http://api:8000` |
| `/api/v3/workspaces/{id}/queue/status` | `/v3/workspaces/{id}/queue/status` | `http://api:8000` |
| `/api/health` | `/health` | `http://api:8000` |
| `/api/logs/{service}` | `/logs/{service}` | `http://honcho-log-sidecar:9999` |

This eliminates CORS entirely — the browser talks only to `localhost:3000`.

---

## Features

- **Dark/Light theme** — Toggle via sidebar button, persists to localStorage, respects `prefers-color-scheme`
- **Reduced motion** — Toggle via sidebar button, respects `prefers-reduced-motion`
- **Workspace selector** — Switch between workspaces, persists to localStorage
- **Auto-refresh** — Monitoring page polls every 15s, dashboard every 30s, pauses when tab is hidden
- **Error resilience** — Stale data retained on refresh failure, exponential backoff, dismissible error banner
- **Accessibility** — Focus-visible rings, ARIA labels, `aria-live` on auto-updating regions, keyboard navigation
- **Live log tail** — SSE streams from Docker log-sidecar, service selector (API/Deriver/DB/Redis/Dashboard)

---

## Known Issues

| Issue | Notes |
|-------|-------|
| Search returns 500 | API-side: `openrouter/owl-alpha` model no longer exists. Dashboard catches error gracefully. |
| Peer representation empty | Deriver hasn't processed the peer yet. UI shows "No representation available." |

---

## Documentation

- `ARCHITECTURE.md` — System architecture, data flow, reactive layer
- `DEPLOY.md` — Deployment guide, Docker config, security, troubleshooting
- `UX_PLAN.md` — UI/UX modernization plan and phase breakdown
- `docs/DASHBOARD_SPEC_AND_TEST_PLAN.md` — Full specification and test plan
- `docs/SESSION_SUMMARY.md` — Deployment session notes
