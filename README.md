# Honcho Dashboard

SvelteKit SPA dashboard for the [Honcho](https://github.com/plastic-labs/honcho) v3 AI memory platform. Provides real-time visibility into peers, sessions, message history, deriver queue status, and API health.

**Stack:** SvelteKit 2.61 (Svelte 5 runes) + TypeScript + Tailwind CSS v4 + Vite 8 + nginx:alpine + Docker

**Status:** ✅ Deployed at `http://localhost:3000` (bind-mounted nginx:alpine container)

---

## Quick Start

### Prerequisites

- Node.js 20+ and pnpm (for development/build)
- Docker + Docker Compose v1 (for production)
- Running Honcho API at `http://localhost:8000`

### Development

```bash
cd ~/honcho-dashboard
pnpm install
pnpm dev        # Vite dev server at localhost:5173 with API proxy
```

### Production Build + Deploy

```bash
# Option 1: Makefile (recommended)
cd ~/honcho-dashboard
make build      # Production build → ./build/
make deploy     # Build + nginx reload (no container restart)
make rebuild    # Build + full container restart (rare)

# Option 2: Manual
npx vite build  # Output goes to build/
docker exec honcho-deploy_honcho-dashboard_1 nginx -s reload
```

### Full Stack Restart

```bash
# Stack restart preserves the dashboard automatically
# (build/ and nginx/ are bind-mounted from host, not baked in container)
cd ~/honcho-deploy
docker-compose down
docker-compose up -d
```

---

## Architecture

```
Browser (localhost:3000)
        │
        ▼
┌─────────────────────────────────────────────────────┐
│  nginx:alpine container                             │
│  Port 3000                                          │
│                                                     │
│  /              → /usr/share/nginx/html (SPA)       │
│  /_app/*        → hashed assets (immutable cache)   │
│  /api/*         → proxy_pass http://api:8000        │
│  /api/logs/*    → proxy_pass http://log-sidecar:9999│
│  /api/health    → proxy_pass http://api:8000/health │
└────────────┬────────────┬───────────────┬───────────┘
             │            │               │
             ▼            ▼               ▼
        Honcho API   Log-sidecar    Honcho Deriver
         :8000         :9999          (background)
             │
             ▼
     PostgreSQL + pgvector
      Redis (cache)
```

### How the API Proxy Works

All requests from the browser go through nginx at `/api/*`:

| Browser Request | nginx Rewrites To | Backend |
|---|---|---|
| `/api/v3/workspaces/list` | `/v3/workspaces/list` | `http://api:8000` |
| `/api/v3/workspaces/{id}/peers/list` | `/v3/workspaces/{id}/peers/list` | `http://api:8000` |
| `/api/v3/workspaces/{id}/queue/status` | `/v3/workspaces/{id}/queue/status` | `http://api:8000` |
| `/api/health` | `/health` | `http://api:8000` |
| `/api/logs/` | `/logs/` | `http://honcho-log-sidecar:9999` |

**This eliminates CORS entirely** — the browser only talks to `localhost:3000`. The `Access-Control-Allow-Origin` headers in nginx are only needed for direct browser-to-API calls (e.g. from external tools).

### CORS Configuration

nginx reflects the browser's `Origin` header only for origins matching the
`CORS_ORIGINS` environment variable — a regex pattern set at container start.

**Default** (localhost only):
```nginx
CORS_ORIGINS="^https?://localhost(:\d+)?$"
```

**Example — LAN + Dynu:**
```nginx
CORS_ORIGINS="^https?://localhost(:\d+)?$|^https?://192\.168\.\d+\.\d+(:\d+)?$|^https?://.+\.dynu\.net(:\d+)?$"
```

Set this in `docker-compose.override.yml` under the dashboard service's `environment:` block (see below). All origins not matching the pattern are rejected. Credentials are supported.

The template file `nginx/default.conf.template` uses the `${CORS_ORIGINS}` placeholder, which is substituted by `envsubst` via `nginx/docker-entrypoint.sh` at container start. Only `CORS_ORIGINS` is substituted — nginx's own variable references (`$http_origin`, `$request_method`, etc.) are preserved.

---

## Project Structure

```
~/honcho-dashboard/
├── build/                          # SvelteKit static output (bind-mounted into nginx)
│   ├── index.html                  # SPA entry point
│   └── _app/                       # Hashed JS/CSS bundles
├── nginx/
│   └── default.conf                # nginx config (bind-mounted)
├── src/
│   ├── lib/
│   │   ├── api/
│   │   │   ├── types.ts            # Auto-generated from OpenAPI spec (do not edit)
│   │   │   ├── honcho.ts           # HonchoClient class — typed API wrapper
│   │   │   └── honcho.test.ts      # Unit tests
│   │   ├── stores.ts              # Global Svelte stores (workspace, peers, sessions, theme)
│   │   ├── realtime.ts            # autoRefresh() helper with error backoff
│   │   └── components/
│   │       └── Sidebar.svelte     # Navigation sidebar with workspace selector, theme/motion toggles
│   ├── routes/
│   │   ├── +layout.svelte         # Root layout (sidebar + error banner)
│   │   ├── +page.svelte           # Dashboard overview (stat cards + recent sessions)
│   │   ├── peers/
│   │   │   ├── +page.svelte       # Peer list (search, copy ID, delete)
│   │   │   └── [peerId]/+page.svelte  # Peer detail (info, card, representation tabs)
│   │   ├── sessions/
│   │   │   ├── +page.svelte       # Session list (search, sort, recent first)
│   │   │   └── [sessionId]/+page.svelte  # Session detail (message timeline, add message)
│   │   ├── chat/+page.svelte      # Dialectic chat (peer selector, reasoning levels)
│   │   ├── search/+page.svelte    # Semantic search with term highlighting
│   │   ├── monitoring/+page.svelte  # Queue status + API health (auto-refresh 15s/30s)
│   │   └── logs/+page.svelte      # Live log tail (SSE from log-sidecar)
│   ├── app.css                    # Tailwind CSS v4 + design tokens (dark/light themes)
│   └── app.html                   # HTML shell (Inter font, <html> dark mode class)
├── scripts/
│   └── fix-build.js               # RETIRED — SvelteKit 2.61 fixed the upstream issue
├── Makefile                       # build / deploy / rebuild targets
├── package.json                   # pnpm dependencies
├── svelte.config.js               # SvelteKit config (adapter-static → build/)
├── vite.config.ts                 # Vite + Tailwind + SvelteKit plugins
├── ARCHITECTURE.md                # Detailed architecture docs
├── DEPLOY.md                      # Deployment guide
├── UX_PLAN.md                     # UI/UX modernization plan
├── docs/
│   ├── DASHBOARD_SPEC_AND_TEST_PLAN.md  # Full specification + test plan
│   └── SESSION_SUMMARY.md         # Deployment session notes
└── README.md                      # This file
```

---

## Pages

### Overview (`/`)
**Stat cards:** Peers count, Sessions count, Queue pending work units, Health status.
**Recent sessions:** Last 5 sessions sorted by creation time, showing ID, peer, active status, and relative timestamp.
**Auto-refresh:** Queue and health polled every 30 seconds. Pauses when browser tab is hidden.

### Peers (`/peers`)
**Peer list:** All peers in current workspace. Search by ID or name. Copy ID to clipboard. Delete with confirmation.
**Peer detail** (`/peers/{peerId}`): Three tabs — Info (metadata), Card (peer card text), Representation (Honcho's curated knowledge about the peer).

### Sessions (`/sessions`)
**Session list:** All sessions in workspace. Search by ID. Sort by creation time (newest first by default).
**Session detail** (`/sessions/{sessionId}`): Message timeline (up to 200 messages). Add message form (peer ID + content).

### Dialectic Chat (`/chat`)
Query a peer's representation using natural language. Select reasoning level (minimal → max). Calls `/api/v3/workspaces/{id}/peers/{peerId}/chat`. Shows raw API response.

### Search (`/search`)
Semantic search across all messages in workspace. Term highlighting in results. Calls `/api/v3/workspaces/{id}/search`.

### Monitoring (`/monitoring`)
**Queue status:** Pending, in-progress, and completed work units per session. Auto-refresh every 15 seconds.
**API health:** OK/error status. Auto-refresh every 30 seconds.

### Log Tail (`/logs`)
Live SSE stream from Docker log-sidecar. Select service: API, Deriver, Database, Redis, Dashboard.
Features: auto-scroll toggle, search/filter, max 5000 lines (older lines pruned).

---

## Deployment Model

### Bind-Mount Pattern (Current)

The dashboard container is `nginx:alpine` — no custom Dockerfile. Everything is bind-mounted from the host:

| Mount | Host Path | Container Path | Purpose |
|---|---|---|---|
| SPA assets | `~/honcho-dashboard/build/` | `/usr/share/nginx/html` | SvelteKit static output |
| nginx config | `~/honcho-dashboard/nginx/default.conf` | `/etc/nginx/conf.d/default.conf` | Proxy + SPA routing |

**Why bind-mounts:**
- Dashboard updates (`make deploy`) don't need container rebuild
- `docker-compose down/up` preserves the dashboard automatically
- No custom Dockerfile to maintain
- nginx config changes take effect with `nginx -s reload`

### docker-compose Integration

The dashboard is defined in `~/honcho-deploy/docker-compose.override.yml`:

```yaml
services:
  honcho-dashboard:
    image: nginx:alpine
    entrypoint: ["/bin/sh", "/docker-entrypoint.sh"]
    volumes:
      - /home/user/honcho-dashboard/build:/usr/share/nginx/html:ro
      - /home/user/honcho-dashboard/nginx/default.conf.template:/etc/nginx/templates/default.conf.template:ro
      - /home/user/honcho-dashboard/nginx/docker-entrypoint.sh:/docker-entrypoint.sh:ro
    ports:
      - "3000:3000"
    environment:
      - CORS_ORIGINS=^https?://localhost(:\d+)?$
    depends_on:
      api:
        condition: service_healthy
    restart: unless-stopped
```

**Note:** The nginx config template (`default.conf.template`) and entrypoint script (`docker-entrypoint.sh`) live in the `nginx/` directory of this repo. The `docker-compose.override.yml` lives in a separate `~/honcho-deploy/` directory (not in this repo) — it's deployment-specific. Adjust paths and `CORS_ORIGINS` to match your setup.

Auto-loaded by `docker-compose up` — no `-f` flags needed.

### Alternative: Dockerfile Build (Not Used)

The repo contains `docker-compose.dashboard.yml` for building a custom image, but the bind-mount approach is preferred for this deployment. The Dockerfile exists for reference.

---

## API Client

The `HonchoClient` class (`src/lib/api/honcho.ts`) wraps the Honcho v3 API:

| Method | Endpoint | Description |
|---|---|---|
| `listWorkspaces()` | `POST /v3/workspaces/list` | List all workspaces |
| `listPeers()` | `POST /v3/workspaces/{id}/peers/list` | List peers in workspace |
| `getPeer(id)` | `GET /v3/workspaces/{id}/peers/{peerId}` | Get peer details |
| `getPeerCard(id)` | `GET /v3/workspaces/{id}/peers/{peerId}/card` | Get peer card |
| `getPeerRepresentation(id)` | `POST /v3/workspaces/{id}/peers/{peerId}/representation` | Get curated representation |
| `peerChat(id, query)` | `POST /v3/workspaces/{id}/peers/{peerId}/chat` | Query peer's representation |
| `listSessions()` | `POST /v3/workspaces/{id}/sessions/list` | List sessions |
| `getSessionMessages(id)` | `POST /v3/workspaces/{id}/sessions/{sid}/messages/list` | Get session messages |
| `addMessage(sid, data)` | `POST /v3/workspaces/{id}/sessions/{sid}/messages` | Add message to session |
| `getSessionContext(id)` | `GET /v3/workspaces/{id}/sessions/{sid}/context` | Get session context |
| `search(query)` | `POST /v3/workspaces/{id}/search` | Semantic search |
| `getQueueStatus()` | `GET /v3/workspaces/{id}/queue/status` | Deriver queue status |
| `healthCheck()` | `GET /health` | API health |

All requests go through nginx proxy (`/api/*` → `http://api:8000/*`).

---

## Realtime System

The `autoRefresh()` helper (`src/lib/realtime.ts`) provides polling with error backoff:

```typescript
const store = autoRefresh<T>(
  () => client.getQueueStatus(),  // async fetcher
  15_000                          // interval (ms)
);

store.start();    // immediate fetch + polling
store.stop();     // clean teardown
store.refresh();  // manual refresh, resets backoff
```

**Error backoff:** Doubles interval on consecutive errors, caps at 5 minutes, resets on success.
**Stale data:** Errors don't clear the last successful value — stale data stays visible.
**Tab visibility:** Polling pauses when browser tab is hidden, resumes when visible.

---

## Theming

**Dark/Light toggle:** Persists to `localStorage` key `honcho_theme`. Defaults to system `prefers-color-scheme`. Toggled via sidebar button.

**Reduced motion:** Persists to `localStorage` key `honcho_reduced_motion`. Disables CSS transitions/animations.

**Design tokens:** Defined in `app.css` as CSS custom properties. Both themes supported.

---

## Security

### nginx Security Headers

```nginx
add_header X-Frame-Options "SAMEORIGIN" always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-XSS-Protection "1; mode=block" always;
```

### CORS

- Origins reflected only for trusted LAN/public domains
- Credentials supported
- OPTIONS preflight handled before proxy (returns 204)

### No Authentication

The dashboard has **no built-in auth**. It relies on:
1. LAN-only access (ports not exposed to internet)
2. `AUTH_USE_AUTH=false` in Honcho (self-hosted, no JWT required)

---

## Known Issues

| Issue | Status | Notes |
|---|---|---|
| Search returns 500 | API-side | `openrouter/owl-alpha` may not support search endpoint. Dashboard catches error gracefully. |
| Peer representation empty | Transient | Deriver hasn't processed the peer yet. UI shows "No representation available." |
| Log-sidecar SSE disconnects | Occasional | nginx `proxy_read_timeout 86400s` (24h). Browser reconnects automatically. |
| Redis memory overcommit warning | Cosmetic | Host needs `sysctl vm.overcommit_memory=1`. Doesn't affect dashboard. |

---

## Related Documentation

| Document | Location |
|---|---|
| Honcho deployment (full stack) | `~/honcho-deploy/README.md` |
| Honcho deployment reference | `~/.hermes/skills/devops/self-hosted-home-server/references/honcho-deployment.md` |
| Dashboard deployment reference | `~/.hermes/skills/hermes-agent/honcho-memory-provider/references/dashboard-deployment.md` |
| Deriver queue troubleshooting | `~/.hermes/skills/hermes-agent/honcho-memory-provider/references/deriver-queue-troubleshooting.md` |
| Honcho v3 API docs | https://honcho.dev/docs |
| Skill: honcho memory provider | `~/.hermes/skills/hermes-agent/honcho-memory-provider/SKILL.md` |
| Skill: self-hosted home server | `~/.hermes/skills/devops/self-hosted-home-server/SKILL.md` |
