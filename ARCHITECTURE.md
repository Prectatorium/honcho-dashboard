# Honcho Dashboard — Architecture & Implementation Guide

> **Status:** ✅ Deployed and running (2026-05-29)
> **Stack:** SvelteKit 2.61 (Svelte 5 runes) + TypeScript + Tailwind CSS v4 + Vite 8 + nginx + Docker

---

## 1. System Architecture

### 1.1 High-Level Diagram

```
┌──────────────────────────────────────────────────────┐
│                  Browser (LAN)                       │
│  ┌────────────────────────────────────────────────┐  │
│  │           SvelteKit Dashboard (SPA)            │  │
│  │                                                │  │
│  │  ┌──────────┐  ┌──────────┐  ┌─────────────┐   │  │
│  │  │ Overview │  │  Peers   │  │  Sessions   │   │  │
│  │  │ Page     │  │  Pages   │  │  Pages      │   │  │
│  │  └────┬─────┘  └────┬─────┘  └──────┬──────┘   │  │
│  │       │             │               │          │  │
│  │  ┌────▼─────────────▼───────────────▼────────┐ │  │
│  │  │         Reactive Data Layer               │ │  │
│  │  │  (stores.ts + autoRefresh + HonchoClient) │ │  │
│  │  └────────────────┬──────────────────────────┘ │  │
│  │                   │ fetch('/api/v3/...')       │  │
│  └───────────────────┼────────────────────────────┘  │
└──────────────────────┼───────────────────────────────┘
                       │
┌──────────────────────┼───────────────────────────────┐
│                      ▼                               │
│  ┌────────────────────────────────────────────────┐  │
│  │         nginx (port 3000)                      │  │
│  │  /             → static SPA files              │  │
│  │  /_app/        → immutable hashed assets       │  │
│  │  /api/v3/*     → /v3/* → honcho-api:8000       │  │
│  │  /api/logs/*   → /logs/* → honcho-log-sidecar:9999 │  │
│  │  /api/health   → /health → honcho-api:8000     │  │
│  └────────────────────────────────────────────────┘  │
│                                                      │
│  ┌────────────────────┐  ┌────────────────────────┐  │
│  │  Honcho API :8000  │  │  Log Sidecar :9999     │  │
│  │  PostgreSQL :5432  │  │  (same network)        │  │
│  │  Redis :6379       │  │                        │  │
│  │  Deriver           │  │                        │  │
│  └────────────────────┘  └────────────────────────┘  │
│                  Docker Network                      │
└──────────────────────────────────────────────────────┘
```

### 1.2 Technology Choices

| Layer | Choice | Rationale |
|-------|--------|-----------|
| **Frontend** | SvelteKit (Svelte 5 runes) | Zero virtual DOM, small bundle (~10-15KB), built-in routing, TypeScript-first |
| **UI Components** | Custom (Tailwind CSS v4) | No external UI lib dependency; full control over design tokens |
| **State Management** | Svelte 5 runes + stores | `$state`/`$derived`/`$effect` + module-level stores |
| **API Client** | `HonchoClient` class | Thin wrapper over `fetch`; typed via OpenAPI-generated types |
| **Reverse Proxy** | nginx (Alpine) | Serves static SPA + proxies `/api/*`; eliminates CORS |
| **Build Output** | Static (`adapter-static`) | No Node.js server in production; nginx serves pre-built files |
|| **Container** | `nginx:alpine` with bind-mounted build output | No image rebuild for code changes; build on host, serve from container |

---

## 2. Data Flow & Reactive Layer

### 2.1 Store Architecture

```
┌────────────────────────────────────────────────────────────┐
│                     Svelte Components                      │
│  (subscribe to stores via $store syntax)                   │
└──────────────────────────┬─────────────────────────────────┘
                           │ read / write
┌──────────────────────────▼─────────────────────────────────┐
│                    Module-Level Stores                     │
│  workspaceId, workspaces, peers, sessions, loading, error  │
│  theme, reducedMotion                                      │
└──────────────────────────┬─────────────────────────────────┘
                           │ load*() functions
┌──────────────────────────▼─────────────────────────────────┐
│                   autoRefresh (realtime.ts)                │
│  Wraps any async fn with polling + Svelte 5 reactivity     │
│  Used by: Monitoring page, Dashboard overview              │
└──────────────────────────┬─────────────────────────────────┘
                           │ fetch()
┌──────────────────────────▼─────────────────────────────────┐
│                   HonchoClient (honcho.ts)                 │
│  Typed API client; all methods return Promises             │
│  Base URL: /api/v3 (proxied through nginx)                 │
└──────────────────────────┬─────────────────────────────────┘
                           │ HTTP
                    ┌──────▼────────┐
                    │  nginx :3000  │
                    │  /api/* →     │
                    │  honcho:8000  │
                    └───────────────┘
```

### 2.2 Data Loading Patterns

**One-shot load** (pages that don't need live updates):
```typescript
$effect(() => { loadPeers(get(workspaceId)); });
```

**Auto-refresh** (monitoring/overview pages):
```typescript
const queue = autoRefresh(
  () => new HonchoClient(get(workspaceId)).getQueueStatus(),
  15_000 // 15 seconds
);
onMount(() => queue.start());
onDestroy(() => queue.stop());
```

### 2.3 Polling Intervals

| Data | Interval | Rationale |
|------|----------|-----------|
| Deriver queue status | 15s | Fast feedback on queue drain; low API cost |
| API health | 30s | Health changes rarely; avoid noise |
| Dashboard stats | 30s | Peers/sessions counts don't change rapidly |
| Peer/session lists | Manual only | User-triggered navigation; no auto-refresh |
| Dialectic chat | N/A | Request/response; no polling |
| Search | N/A | Request/response; no polling |
| Log tail | SSE | Server-sent events; no polling |

---

## 3. Type Safety

Types are generated from the running Honcho API instance:

```bash
curl -s http://localhost:8000/openapi.json > honcho-openapi.json
npx openapi-typescript honcho-openapi.json -o src/lib/api/types.ts
```

**Rules:**
- `src/lib/api/types.ts` is **auto-generated** — never edit manually
- All component props and store types must reference generated types, not `any`
- The `HonchoClient` class re-exports commonly used types for convenience

---

## 4. Pages

| Route | Title | Key Features |
|-------|-------|--------------|
| `/` | Dashboard | 4 stat cards, recent sessions, auto-refresh 30s |
| `/peers` | Peers | Search, copy ID, delete with confirmation modal |
| `/peers/[peerId]` | Peer Detail | Info/Card/Representation tabs, save card |
| `/sessions` | Sessions | Search, sort by date, status badges |
| `/sessions/[sessionId]` | Session Detail | Message timeline, add message form |
| `/chat` | Dialectic Chat | Peer selector, reasoning levels, markdown response |
| `/search` | Search | Semantic search with term highlighting |
| `/monitoring` | Monitoring | Queue progress bar, auto-refresh 15s/30s |
| `/logs` | Log Tail | SSE streams, service selector, search/filter |

---

## 5. Error Handling

| Scenario | Behavior |
|----------|----------|
| API unreachable on load | Error banner + "Retry" button |
| API fails during auto-refresh | Stale data retained; error indicator; backoff |
| API returns 404 | "Not found" message; navigate back |
| API returns 500 | Error message from response; suggest checking logs |
| Network offline | "Failed to fetch" in error banner |

---

## 6. Accessibility

- `aria-label` on all icon-only buttons
- `aria-live="polite"` on auto-updating content (queue, health)
- `role="alert"` on error banners
- `:focus-visible` ring (amber, 2px offset) on all interactive elements
- Skip-to-content link at page top
- Touch targets ≥ 44×44px
- Respects `prefers-reduced-motion`
- WCAG AA color contrast (4.5:1 minimum)

---

## 7. Performance

- **Bundle size:** < 50KB gzipped initial load
- **Code splitting:** Automatic per-route via SvelteKit
- **Static assets:** Hashed filenames, 1-year cache
- **API calls:** Parallel where possible, auto-refresh only on active pages

---

## 8. Deployment

See `DEPLOY.md` for nginx configuration, Docker setup, and update procedures.
