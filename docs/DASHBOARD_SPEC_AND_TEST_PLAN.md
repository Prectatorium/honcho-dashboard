# Honcho Dashboard — Specification & Comprehensive Test Plan

> **Generated:** 2026-05-28
> **Stack:** SvelteKit (Svelte 5 runes) + TypeScript + Tailwind CSS v4 + Vite + nginx + Docker
> **Status:** Active development — Phase 1-2 complete (design tokens, dark mode, base layout); Phase 3+ in progress
> **Deployed URL:** `http://<host>:3000` (LAN-only, nginx on port 3000)

---

## Table of Contents

1. [Summary of Inferred Dashboard Features](#1-summary)
2. [Detailed Specification](#2-specification)
3. [Browser Testing Plan](#3-testing-plan)
   - 3.1 Functional Testing
   - 3.2 Visual & Layout Testing
   - 3.3 Performance Testing
   - 3.4 Cross-Browser & Device Testing
   - 3.5 Edge Cases & Error Handling
4. [Manual Exploratory Testing Checklist](#4-checklist)
5. [Suggested Automation (Playwright)](#5-automation)

---

## 1. Summary of Inferred Dashboard Features <a name="1-summary"></a>

| Feature | Status | Notes |
|---------|--------|-------|
| **Overview / Dashboard** | ✅ Deployed (vanilla JS) / 🔄 SvelteKit in progress | 4 stat cards (Peers, Sessions, Queue, Health) + recent sessions table |
| **Peers List** | 🔄 SvelteKit written, not yet deployed | Searchable table, copy ID, delete with confirmation modal |
| **Peer Detail** | 🔄 SvelteKit written, not yet deployed | Tabs: Info / Peer Card / Representation; save card back to API |
| **Sessions List** | 🔄 SvelteKit written, not yet deployed | Searchable, sortable by date, status badges |
| **Session Detail** | 🔄 SvelteKit written, not yet deployed | Message timeline (bubble layout), add message form, peer ID badges |
| **Dialectic Chat** | 🔄 SvelteKit written, not yet deployed | Peer selector, reasoning level segmented control, chat-style response |
| **Search** | 🔄 SvelteKit written, not yet deployed | Semantic search with term highlighting |
| **Monitoring** | 🔄 SvelteKit written, not yet deployed | Auto-refresh (15s queue, 30s health), progress bar, session queue sorted by pending |
| **Log Tail** | 📋 Planned (separate static HTML + SSE) | Sidecar container tails Honcho API logs |
| **Dark/Light Theme** | ✅ Implemented | CSS custom properties + `.dark` class on `<html>`; localStorage persistence; system preference detection |
| **Reduced Motion** | ✅ Implemented | `prefers-reduced-motion` + manual toggle; `.no-transitions` class disables all CSS transitions/animations |
| **Workspace Selector** | ✅ Implemented | Populated from `/v3/workspaces/list`; persists to localStorage; changing reloads current page data |
| **Responsive Sidebar** | 🔄 SvelteKit: collapse button implemented | Collapses to hamburger button; auto-collapse at <1024px planned |
| **Error Banner** | ✅ Implemented | Global dismissible banner in root layout; per-page local error handling |
| **Accessibility** | 🔄 Partial | `aria-label` on icon buttons, `aria-live="polite"` on auto-updating regions, focus-visible rings, skip-to-content planned |

### Key Architectural Notes

- **API contract:** All Honcho API calls go through `/api/v3/*` which nginx proxies to `honcho-api:8000/v3/*`. The health check endpoint (`/api/health`) is currently misconfigured — it returns 404.
- **Type safety:** OpenAPI types generated via `openapi-typescript` into `src/lib/api/types.ts` (3,372 lines). HonchoClient class wraps all endpoints with typed methods.
- **Reactive data layer:** Svelte 5 runes (`$state`, `$derived`, `$effect`) + module-level stores (`stores.ts`) + `autoRefresh` helper with error backoff and visibility-based pause.
- **Polling intervals:** Queue status 15s, API health 30s, dashboard stats 30s. Peer/session lists are manual-load only (on navigation).
- **No authentication:** LAN-only deployment. API keys injected at nginx level if/when needed.

---

## 2. Detailed Specification <a name="2-specification"></a>

### 2.1 Purpose & User Roles

**Purpose:** Operational dashboard for the Honcho AI memory platform. Provides visibility into peers, sessions, message history, deriver queue status, and API health. Enables semantic search across messages and peer representations.

**User Roles:**

| Role | Access | Notes |
|------|--------|-------|
| **Admin** | Full read/write | Can delete peers, manage peer cards, add messages, view all data |
| **Viewer** | Read-only | Can view all pages but cannot delete, modify cards, or add messages |
| **API Service** | N/A | The Honcho API (port 8000) is the sole data source; the dashboard is a pure client |

*Note: Role-based access control is not yet implemented. Currently all users have admin-level access.*

### 2.2 Layout & Navigation

```
┌────────────────────────────────────────────────────────────────┐
│ ┌────────────┐ ┌─────────────────────────────────────────────┐ │
│ │ SIDEBAR    │ │ MAIN CONTENT AREA                           │ │
│ │            │ │                                             │ │
│ │ 🧠 Honcho  │ │  [Error Banner — full width, dismissible]   │ │
│ │[ws sel]    │ │                                             │ │
│ │            │ │                                             │ │
│ │ 📊 Overv.  │ │                                             │ │
│ │ 👥 Peers   │ │                                             │ │
│ │ 💬 Sess.   │ │                                             │ │
│ │ 🧠 Chat    │ │                                             │ │
│ │ 🔍 Search  │ │                                             │ │
│ │ 📈 Monit.  │ │                                             │ │
│ │ 📜 Logs    │ │                                             │ │
│ │            │ │                                             │ │
│ │ 🌙 ⚡      │ │                                             │ │
│ │ ws count   │ │                                             │ │
│ │            │ │  .p-6.max-w-6xl.mx-auto                     │ │
│ │            │ │   └─ Page-specific content                  │ │
│ └────────────┘ └─────────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────┘
```

**Sidebar:**
- Fixed width: `w-64` (16rem / 256px), `shrink-0`
- Full-height flex column: header (logo + workspace selector), nav links (flex-1 with overflow-y-auto), footer (theme toggle, motion toggle, workspace count)
- Collapse: `×` button hides sidebar, replaced by `☰` hamburger button at `absolute top-3 left-3 z-50`
- Planned: auto-collapse at `<1024px` viewport width (drawer pattern on mobile)

**Nav links — 7 items:**

| Path | Label | Icon | Behavior |
|------|-------|------|----------|
| `/` | Overview | 📊 | SPA route, auto-refresh 30s |
| `/peers` | Peers | 👥 | SPA route, manual load |
| `/sessions` | Sessions | 💬 | SPA route, manual load |
| `/chat` | Dialectic Chat | 🧠 | SPA route, no data load |
| `/search` | Search | 🔍 | SPA route, no pre-load |
| `/monitoring` | Monitoring | 📈 | SPA route, auto-refresh 15s/30s |
| `/logs` | Log Tail | 📜 | External (full page navigation, separate HTML) |

**Active state:** `bg-secondary`, `font-semibold`, `text-foreground`, left border `border-l-2 border-l-accent`, `pl-[10px]` (compensates for border).

**Footer toggles:**
- Theme toggle (sun/moon SVG icons) — aria-label: "Switch to light/dark mode"
- Motion toggle (play/activity SVG icons) — aria-label: "Reduce motion" / "Enable animations"
- Workspace count badge

### 2.3 Expected Pages / Views

#### 2.3.1 Overview (`/`)

- **Header:** "Dashboard" title, workspace name, "Updated: {relative time}" timestamp
- **Stat cards (4):** Peers (count, info/blue), Sessions (count), Queue (pending count, warning/yellow), Health (● Healthy green / ● Down red)
- **Recent Sessions table:** Top 5 by `created_at` descending. Columns: ID (monospace, truncated, link), Peer (name or "—"), Status (Active/Inactive badge), Created (relative time)
- **Data sources:** `GET /v3/workspaces/{id}/queue/status`, `GET /api/health`, `POST /v3/workspaces/{id}/peers/list`, `POST /v3/workspaces/{id}/sessions/list`
- **Auto-refresh:** Queue + health + peers + sessions every 30s; pauses on tab hidden
- **Empty state:** "No sessions yet" when session count is 0

#### 2.3.2 Peers List (`/peers`)

- **Header:** "Peers" title, "{N} peers" count
- **Search:** Text input, client-side filter on `id` and `name`, clearable (× button), width `w-60`
- **Table columns:** ID (monospace, link to detail, copy button), Created (relative time with absolute title tooltip), Metadata (field count badge), Actions (Delete button)
- **Loading:** Skeleton rows (5 placeholder rows)
- **Empty state:** "👥 No peers yet" or "No peers match your search"
- **Delete flow:** Click Delete → confirmation modal (backdrop blur, "Are you sure?" + peer ID in `<code>`, Cancel + Delete buttons) → `DELETE /v3/workspaces/{id}/peers/{peerId}` → reload list
- **Copy ID:** Click clipboard icon → `navigator.clipboard.writeText()` with textarea fallback → checkmark icon for 1.5s
- **Data source:** `POST /v3/workspaces/{id}/peers/list` (loaded on mount + workspace change)

#### 2.3.3 Peer Detail (`/peers/[peerId]`)

- **Header:** Back link "← Back to Peers", peer ID in monospace
- **Tabs:** Info | Peer Card | Representation (underline active state)
- **Info tab:** ID, Workspace, Created (pre-formatted), Metadata (JSON `<pre>`), Configuration (JSON `<pre>`)
- **Peer Card tab:** `<textarea>` (12 rows, monospace), Save Card button → `PUT /v3/workspaces/{id}/peers/{peerId}/card`
- **Representation tab:** `<pre>` with representation text, or "No representation available" message
- **Not found state:** "🔍 Peer not found" with back link
- **Data sources:** `GET /v3/workspaces/{id}/peers/{peerId}` (optional), `GET .../peers/{peerId}/card`, `POST .../peers/{peerId}/representation`

#### 2.3.4 Sessions List (`/sessions`)

- **Header:** "Sessions" title, "{N} sessions" count
- **Search:** Same pattern as peers (client-side filter on `id`)
- **Table columns:** Session ID (monospace, link to detail), Status (colored dot + "Active"/"Inactive"), Created (sortable, click header toggles ↑/↓)
- **Empty state:** "💬 No sessions yet" or "No sessions match your search"
- **Data source:** `POST /v3/workspaces/{id}/sessions/list`

#### 2.3.5 Session Detail (`/sessions/[sessionId]`)

- **Header:** Back link "← Back to Sessions", session ID in monospace
- **Message timeline:** Scrollable container with speech-bubble layout
  - User messages: aligned right (amber/card bg) — currently heuristic: `peer_id === 'user-default-hermes-agent'`
  - Agent messages: aligned left (muted bg)
  - Each message: peer ID badge (monospace, secondary bg), timestamp (12hr format), content (whitespace-pre-wrap), optional token count
- **Add message form:** Sticky bottom, Peer ID input (with `<datalist>` of existing peer IDs), content input, Send button
  - Enter key submits, validation: both fields required
  - On submit: `POST /v3/workspaces/{id}/sessions/{sessionId}/messages` → reload messages → clear content
- **Loading:** Skeleton bubbles (4 random-aligned)
- **Empty state:** "No messages in this session"
- **Data sources:** `GET /v3/workspaces/{id}/sessions/{sessId}`, `POST .../sessions/{sessId}/messages/list` (limit 200), `POST .../sessions/{sessId}/messages`

#### 2.3.6 Dialectic Chat (`/chat`)

- **Header:** "🧠 Dialectic Chat" title, subtitle
- **Controls:** Peer selector (dropdown, populated from loaded peers, default "hermes"), Reasoning level (segmented control: minimal | low | medium | high | max)
- **Chat area:** Scrollable, response shown in card with copy button
  - Simple markdown formatting: `**bold**`, `*italic*`, `` `code` ``, `\n` → `<br/>`
  - Formatted via `@html` (innerHTML) — note: potential XSS if API returns untrusted content; current trust model: API is trusted
- **Input form:** Sticky bottom, text input + "Ask Honcho" button
  - Enter key submits, loading state shows bouncing dots animation + "Thinking" text
  - Disabled state when loading or empty query
- **Empty state:** "🧠 Ask Honcho about a peer's preferences..." with keyboard hint
- **Data source:** `POST /v3/workspaces/{id}/peers/{peerId}/chat` (bypasses HonchoClient, uses raw fetch)

#### 2.3.7 Search (`/search`)

- **Header:** "Search" title, subtitle
- **Search input:** Full-width with clear button + "Search" button
  - Enter key triggers search
- **Results:** Cards showing ID, peer link, session link, token count, content with `<mark>` highlighting
  - Highlight: amber-200/30 bg, case-insensitive regex
- **Loading:** 3 skeleton cards
- **Empty state:** "🔍 No results found"
- **Data source:** `POST /v3/workspaces/{id}/search` with `{ query, limit: 20 }`

#### 2.3.8 Monitoring (`/monitoring`)

- **Header:** "Monitoring" title, "Honcho API status and Deriver queue" subtitle, last-updated timestamp, Refresh button
- **KPI cards (3, `sm:grid-cols-3`):**
  - API Health (● Healthy green / ● Unreachable red, dot indicator) — `aria-live="polite"` region
  - Active Sessions (count from queue sessions)
  - Completion Rate (progress bar with percentage)
- **Deriver Queue card:** Total, Completed (green), In Progress (blue/info), Pending (warning)
- **Session Queue Details:** Scrollable list (max-h-80), sorted by pending (highest first), session ID link + pending count
- **Error display:** Destructive-colored banner above KPI cards when queue fetch fails
- **Data sources:** `GET /v3/workspaces/{id}/queue/status` (15s auto-refresh), `GET /api/health` (30s auto-refresh)
- **Visibility handling:** Pauses polling on tab hidden (`visibilitychange`)
- **Error backoff:** Doubles interval on consecutive errors (15s → 30s → 60s), resets on success

#### 2.3.9 Log Tail (`/logs`)

- **Separate static page** (not SvelteKit router)
- Sidecar container tails Honcho API/Deriver containers via Docker socket
- Uses EventSource (SSE) for live log streaming
- *Note: Not covered in detail in this document — requires separate SSE testing*

### 2.4 Key UI Components

| Component | Usage | Location |
|-----------|-------|----------|
| **Stat cards** | KPI display on Overview + Monitoring | `.stat-card` / `.bg-card.border.rounded-lg.p-4` |
| **Tables** | Peer list, Session list, Recent sessions | `.bg-card.border.rounded-lg.overflow-hidden > table` |
| **Progress bar** | Queue completion, session processing | `.bg-muted.rounded-full.h-2 > .bg-primary` |
| **Badges** | Active/Inactive status, metadata count | `.bg-success/10.text-success.rounded-full` / `.bg-secondary.rounded-full` |
| **Status dots** | Health indicator, session status | `.w-2.h-2.rounded-full` / `.w-1.5.h-1.5.rounded-full` |
| **Search input** | Peers, Sessions, Search pages | `.bg-background.border.rounded-md.pl-3.pr-8` with clear button |
| **Delete confirmation** | Peer deletion | Fixed overlay: `fixed.inset-0.bg-black/40.backdrop-blur-sm` |
| **Tabs** | Peer detail (Info/Card/Representation) | Underline style with `border-b-2` active state |
| **Segmented control** | Reasoning level in Chat | `.flex.bg-muted.rounded-md.p-0.5` with `.bg-primary` active |
| **Message input** | Chat input, Message form, Search | Flex row with input + button, Enter key submit |
| **Skeleton loading** | All pages during data fetch | `.skeleton` class with `@keyframes shimmer` animation |
| **Error banner** | Global errors | `.bg-destructive/10.text-destructive.px-4.py-3.border-b` |
| **Theme toggle** | Dark/light mode | Sidebar footer, sun/moon SVG icons |
| **Motion toggle** | Reduce animations | Sidebar footer, play/activity SVG icons |
| **Copy button** | Peer IDs, Chat response | Clipboard API with checkmark feedback |
| **Dropdown/select** | Workspace selector, Peer selector, Reasoning | Native `<select>` elements styled with Tailwind |
| **Modals** | Delete confirmation | Fixed overlay with `z-50`, backdrop blur |

### 2.5 Data Sources

| Endpoint | Method | Used By | Response Shape |
|----------|--------|---------|----------------|
| `/v3/workspaces/list` | POST | Workspace selector, init | `Page_Workspace_` (`items`, `total`, `page`, `size`, `pages`) |
| `/v3/workspaces/{id}/peers/list` | POST | Peers page | `Page_Peer_` |
| `/v3/workspaces/{id}/peers/{peerId}` | GET | Peer detail (optional) | `Peer` |
| `/v3/workspaces/{id}/peers/{peerId}/card` | GET/PUT | Peer detail card tab | `{ peer_card: string \| null }` |
| `/v3/workspaces/{id}/peers/{peerId}/representation` | POST | Peer detail rep tab | `{ representation: string }` |
| `/v3/workspaces/{id}/peers/{peerId}/chat` | POST | Dialectic chat | `{ content: string }` |
| `/v3/workspaces/{id}/sessions/list` | POST | Sessions page | `Page_Session_` |
| `/v3/workspaces/{id}/sessions/{sessId}` | GET | Session detail (optional) | `Session` |
| `/v3/workspaces/{id}/sessions/{sessId}/messages/list` | POST | Session detail | `Page_Message_` (`items[]`) |
| `/v3/workspaces/{id}/sessions/{sessId}/messages` | POST | Add message | `Message` |
| `/v3/workspaces/{id}/search` | POST | Search page | `any` (flexible parsing) |
| `/v3/workspaces/{id}/queue/status` | GET | Overview, Monitoring | `QueueStatus` (`total_work_units`, `completed_work_units`, `in_progress_work_units`, `pending_work_units`, `sessions: { [id]: SessionQueueInfo }`) |
| `/api/health` | GET | Overview, Monitoring | `{ status: "ok" }` — **currently returns 404** |
| `/v3/workspaces/{id}/schedule_dream` | POST | (available in client, no UI yet) | `{ status: string }` |
| `/v3/workspaces/{id}/conclusions/list` | POST | (available in client, no UI yet) | `Page_Conclusion_` |

**Local storage keys:**

| Key | Type | Default | Purpose |
|-----|------|---------|---------|
| `honcho_workspace_id` | string | `"hermes"` | Active workspace |
| `honcho_theme` | `"dark" \| "light"` | System preference | Theme selection |
| `honcho_reduced_motion` | boolean | `prefers-reduced-motion` | Motion preference |

### 2.6 State Management

**Module-level stores** (`src/lib/stores.ts`):

| Store | Type | Writable/Derived | Description |
|-------|------|-------------------|-------------|
| `theme` | `Writable<"dark" \| "light">` | Writable (persisted) | Current theme |
| `reducedMotion` | `Writable<boolean>` | Writable (persisted) | Motion preference |
| `workspaceId` | `Writable<string>` | Writable (persisted) | Active workspace ID |
| `workspaces` | `Writable<Workspace[]>` | Writable | List of all workspaces |
| `peers` | `Writable<Peer[]>` | Writable | Loaded peers for current workspace |
| `sessions` | `Writable<Session[]>` | Writable | Loaded sessions for current workspace |
| `loading` | `Writable<boolean>` | Writable | Global loading flag |
| `error` | `Writable<string \| null>` | Writable | Global error message |
| `client` | `Derived<HonchoClient>` | Derived from `workspaceId` | Auto-recreated when workspace changes |

**Component-level state (Svelte 5 runes):**

| Page | Rune | Description |
|------|------|-------------|
| Peers | `$state(search)`, `$state(deleteConfirm)`, `$state(copiedId)` | Search filter, modal state, copy feedback |
| Sessions | `$state(search)`, `$state(sortAsc)` | Search filter, sort direction |
| Peer Detail | `$state(peer)`, `$state(card)`, `$state(representation)`, `$state(loading)`, `$state(activeTab)` | Fetched data, form state, tab |
| Session Detail | `$state(messages)`, `$state(session)`, `$state(loading)`, `$state(newContent)`, `$state(newPeerId)` | Messages, new message form |
| Chat | `$state(query)`, `$state(peerId)`, `$state(reasoningLevel)`, `$state(response)`, `$state(loading)`, `$state(copied)` | Chat form + response |
| Search | `$state(query)`, `$state(results)`, `$state(loading)` | Search form + results |
| Monitoring | `$state(queueStatus)`, `$state(healthStatus)`, `$state(lastUpdated)`, local error states + `autoRefresh` store subscriptions | Real-time data |

**autoRefresh helper** (`src/lib/realtime.ts`):

- Wraps any `() => Promise<T>` with automatic polling
- Features: immediate first fetch, configurable interval, error backoff (doubles on consecutive errors, caps at 5 min), visibility-based start/stop, manual `refresh()`, stale data retention
- Returned store: `{ subscribe, error, start, stop, refresh }`
- Used by: Monitoring page (queue 15s, health 30s), planned for Overview

### 2.7 Responsive Behavior

| Breakpoint | Behavior |
|------------|----------|
| **< 768px** (mobile) | Tables convert to stacked cards (planned); sidebar auto-collapses to overlay drawer; KPI cards stack single-column; search input full-width; chat layout full-screen |
| **768–1023px** (tablet) | 2-column KPI grids (`sm:grid-cols-2` → `sm:grid-cols-3`); tables use horizontal scroll; sidebar may collapse |
| **≥ 1024px** (desktop) | Full sidebar visible; multi-column grids; tables show normally; max content width `max-w-6xl` |

**Current responsive implementations:**
- `stats-grid`: `grid-template-columns: repeat(auto-fit, minmax(200px, 1fr))` (vanilla JS) / `sm:grid-cols-3` (SvelteKit Monitoring)
- Sidebar: explicit `w-64` with collapse toggle (manual); auto-collapse at <1024px planned but not yet implemented
- Max content width: `max-w-6xl mx-auto p-6`
- Sidebar collapse: collapse button exists but auto-collapse breakpoint not yet wired up

**Touch targets:** All interactive elements designed for ≥ 44×44px. Nav links are full-width in sidebar. Buttons have adequate padding.

### 2.8 Accessibility

| Feature | Implementation | Status |
|---------|---------------|--------|
| **Focus rings** | `*:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; border-radius: var(--radius-sm); }` — amber ring | ✅ Implemented |
| **ARIA labels** | All icon-only buttons have `aria-label` (theme toggle: "Switch to light/dark mode"; motion toggle: "Reduce motion / Enable animations"; copy buttons: "Copy peer ID"; clear buttons: "Clear search"; close sidebar: "Collapse sidebar"; delete peer: "Delete") | ✅ Implemented |
| **ARIA live regions** | Monitoring KPI cards: `aria-live="polite" aria-atomic="true"`; last-updated timestamp: `aria-live="polite"` (already partially implemented) | 🔄 Partial |
| **Skip-to-content** | Planned (Phase 5 in UX_PLAN) — visually hidden link at top of page | ❌ Not yet |
| **Landmark roles** | `<nav>`, `<main>` (semantic HTML) — no explicit `role` attributes needed | ✅ Implemented |
| **Color contrast** | Amber accent `#FBBF24` on dark bg `#0F172A` = 7:1+ (WCAG AAA); all text/background combos designed for ≥ 4.5:1 (WCAG AA). Muted text `#94A3B8` on `#0F172A` = 4.6:1 (AA pass) | ✅ Designed for AA |
| **Keyboard navigation** | All interactive elements are native focusable elements (`<a>`, `<button>`, `<input>`, `<select>`, `<textarea>`). Tab order follows DOM order. No `tabindex > 0` used | ✅ Implemented |
| **Reduced motion** | `prefers-reduced-motion` media query detection + manual toggle; `.no-transitions` class on `<html>` disables all CSS transitions/animations via `!important` | ✅ Implemented |
| **Touch targets** | All interactive elements ≥ 44×44px via padding. Sidebar nav links are full-width. | ✅ Implemented |
| **Error announcements** | Error banner does not have `role="alert"` in the vanilla JS version. SvelteKit layout adds `role="alert"` to error banner. | 🔄 Partial |
| **Heading hierarchy** | H1 on each page → H2 for subsections → H3 for cards. Consistent across all pages. | ✅ Implemented |

---

## 3. Browser Testing Plan <a name="3-testing-plan"></a>

### Test Environment

| Variable | Value |
|----------|-------|
| **Browsers** | Chrome 125+ (desktop), Firefox 126+ (desktop), Chrome Android, Safari iOS |
| **Viewports** | 320px (iPhone SE), 375px (iPhone 14), 768px (iPad), 1024px (laptop), 1440px (desktop), 1920px (wide) |
| **Network** | LAN (< 1ms), simulated Slow 3G, offline |
| **API state** | Healthy (all endpoints return 200), degraded (500 errors), unavailable (connection refused) |
| **Data volumes** | Empty (0 items), normal (10-50 items), large (500+ items) |

---

### 3.1 Functional Testing

#### TC-FUNC-01: Overview Page Initial Load
| Field | Value |
|-------|-------|
| **Preconditions** | Dashboard deployed, API healthy, workspace "hermes" exists |
| **Steps** | 1. Navigate to `http://<host>:3000/` |
| **Expected** | Page loads within 2s. Shows "Dashboard" heading. 4 stat cards display with numeric values (not "—"). "Recent Sessions" table shows up to 5 rows. "Updated: just now" timestamp visible. |
| **Edge cases** | With 0 sessions: shows "No sessions yet" instead of table. With API down: shows error banner. With 1000+ sessions: still shows only 5 recent. |

#### TC-FUNC-02: Stat Card Values Accuracy
| Field | Value |
|-------|-------|
| **Preconditions** | Known counts in database: e.g., 8 peers, 36 sessions, 35 queue pending |
| **Steps** | 1. Load Overview page. 2. Record stat card values. 3. Cross-check with direct API calls. |
| **Expected** | Peer count = items in `/v3/workspaces/{id}/peers/list`. Session count = items in `/v3/workspaces/{id}/sessions/list`. Queue = `pending_work_units` from `/v3/workspaces/{id}/queue/status`. |
| **Edge cases** | API returns empty array → shows "0". API returns null → shows "—". Queue API returns 0 total → Health card shows correct status. |

#### TC-FUNC-03: Health Endpoint — Current Bug
| Field | Value |
|-------|-------|
| **Preconditions** | Dashboard deployed with current nginx config |
| **Steps** | 1. Load Overview page. 2. Observe Health card. |
| **Expected (current behavior)** | Health card shows "● Down" because `/api/health` returns 404 through nginx proxy. |
| **Expected (fixed behavior)** | Health card shows "● Healthy" when API is responding. |
| **Fix needed** | Add `location /api/health` in nginx config to proxy correctly, OR use `/v3/health` if available, OR add a health endpoint on the Honcho API. |

#### TC-FUNC-04: Navigation — Route Transitions
| Field | Value |
|-------|-------|
| **Steps** | 1. Load Overview. 2. Click "Peers" in sidebar. 3. Verify URL changes to `/peers`. 4. Click "Sessions". 5. Verify URL `/sessions`. 6. Click "Overview". 7. Verify URL `/`. |
| **Expected** | Each click updates browser URL without full page reload. Sidebar active state updates (highlight moves). Content area changes to correct page. Back button returns to previous page. |
| **Edge cases** | Direct URL access (navigate to `/peers` directly) → page loads correctly. Invalid URL → 404 or fallback. Log Tail → full page navigation to `/logs`. |

#### TC-FUNC-05: Browser Back/Forward
| Field | Value |
|-------|-------|
| **Steps** | 1. Visit Overview → Peers → Sessions. 2. Press Back. 3. Verify Peers page shown. 4. Press Back. 5. Verify Overview. 6. Press Forward. 7. Verify Peers. |
| **Expected** | History stack works correctly. Each back/forward restores correct page. Data may re-fetch or use cached depending on implementation. |
| **Edge cases** | Back after workspace change → workspace selector restores correctly. Forward after error → error state cleared. |

#### TC-FUNC-06: Workspace Selector Change
| Field | Value |
|-------|-------|
| **Preconditions** | Multiple workspaces exist ("hermes", "test-ws") |
| **Steps** | 1. Load Overview. 2. Change workspace selector to "test-ws". |
| **Expected** | Page reloads data for new workspace. Stats update. Recent sessions change. URL doesn't change. Theme/motion preferences preserved. |
| **Edge cases** | Only one workspace → selector shows one option. Workspace has 0 data → shows "0" / "No sessions yet". API error → shows error banner. |

#### TC-FUNC-07: Theme Toggle
| Field | Value |
|-------|-------|
| **Steps** | 1. Load any page (default dark). 2. Click moon/sun toggle. 3. Observe color scheme change. 4. Navigate to another page. 5. Reload browser. |
| **Expected** | Colors change immediately (dark ↔ light) across all elements. Navigate → theme persists. Reload → theme persisted from localStorage. |
| **Edge cases** | System preference = light, user toggles to dark, reloads → dark persists (user override). `prefers-color-scheme` change while page open → follows system only if no manual override stored. |

#### TC-FUNC-08: Motion Toggle
| Field | Value |
|-------|-------|
| **Steps** | 1. With motion ON, hover over nav links → observe translate/shadow transitions. 2. Click motion toggle. 3. Hover again. |
| **Expected** | Motion ON: 150-200ms transitions on hover and focus states. Motion OFF: instant state changes, no transitions. `.no-transitions` class on `<html>`. |
| **Edge cases** | `prefers-reduced-motion: reduce` in OS → dashboard respects it on first load. Manual override after system preference → manual wins. |

#### TC-FUNC-09: Peers — Search & Filter
| Field | Value |
|-------|-------|
| **Steps** | 1. Navigate to Peers. 2. Type partial peer ID in search. 3. Clear search with × button. 4. Search with no matches. |
| **Expected** | Filtering is case-insensitive, matches on `id` and `name`. Results update as you type (no debounce — real-time filter). × button clears input and resets filter. No matches → "No peers match your search" with 👥 emoji. |
| **Edge cases** | Special characters in search → no regex errors (simple `includes`). Empty search → shows all peers. Search with spaces → trimmed or matched literally. |

#### TC-FUNC-10: Peers — Delete with Confirmation
| Field | Value |
|-------|-------|
| **Steps** | 1. Navigate to Peers. 2. Click Delete on a peer. 3. Confirm modal appears. 4. Click Cancel. 5. Modal closes, peer still listed. 6. Click Delete again. 7. Click Delete in modal. |
| **Expected** | Modal has backdrop blur. Shows peer ID in `<code>`. Cancel closes modal. Confirm sends DELETE request, reloads list, peer removed. |
| **Edge cases** | API returns error on delete → error banner shown, modal closes. Click outside modal → modal closes (click-away-to-dismiss). Escape key → should close modal (not currently implemented). |

#### TC-FUNC-11: Peers — Copy Peer ID
| Field | Value |
|-------|-------|
| **Steps** | 1. Hover over peer row. 2. Click clipboard icon. 3. Paste in text editor. 4. Wait 2 seconds. |
| **Expected** | Full peer ID copied to clipboard (not truncated). Icon changes to checkmark for 1.5s. Pasted value matches actual peer ID. |
| **Edge cases** | Clipboard API unavailable → falls back to `prompt('Copy this peer ID:', id)`. Insecure context (non-HTTPS) → textarea + execCommand fallback. |

#### TC-FUNC-12: Sessions — Search & Sort
| Field | Value |
|-------|-------|
| **Steps** | 1. Navigate to Sessions. 2. Type in search. 3. Click "Created" column header. 4. Click again. |
| **Expected** | Search filters by session ID (case-insensitive). First click on Created → sorts ascending (oldest first). Second click → sorts descending (newest first). Arrow indicator toggles ↑/↓. |
| **Edge cases** | Empty table → sort has no effect. Single row → sort has no visible effect. Search + sort combined → filtered results sorted. |

#### TC-FUNC-13: Session Detail — Message Timeline
| Field | Value |
|-------|-------|
| **Steps** | 1. Navigate to Sessions. 2. Click a session ID. 3. View message timeline. |
| **Expected** | Messages sorted chronologically. Each shows: peer ID badge, timestamp (12hr), content. User messages (agent) right-aligned with card bg, agent messages left-aligned with muted bg. Scrollable container. "← Back to Sessions" link works. |
| **Edge cases** | No messages → "No messages in this session". 200+ messages → all shown (limit 200 in API call). Very long message → `break-words` prevents horizontal overflow. Future virtual scrolling needed for >100. |

#### TC-FUNC-14: Session Detail — Add Message
| Field | Value |
|-------|-------|
| **Steps** | 1. In session detail, enter Peer ID. 2. Enter message content. 3. Press Enter or click Send. |
| **Expected** | Message sent via API. Message list refreshes. Content field clears. New message appears in timeline. |
| **Edge cases** | Empty content → button disabled. Empty peer ID → button disabled. API error → error banner. Enter key in peer ID field → should not submit (only in content field). |

#### TC-FUNC-15: Peer Detail — Tabs
| Field | Value |
|-------|-------|
| **Steps** | 1. Navigate to a peer detail. 2. Click "Peer Card" tab. 3. Click "Representation" tab. 4. Click "Info" tab. |
| **Expected** | Active tab has underline (`border-b-2 border-primary`). Content switches correctly. Info shows metadata JSON. Card shows textarea + Save button. Representation shows preformatted text or "not available" message. |
| **Edge cases** | API fails for card/representation → other tabs still work. Empty metadata → section not shown. |

#### TC-FUNC-16: Peer Detail — Save Card
| Field | Value |
|-------|-------|
| **Steps** | 1. Go to Peer Card tab. 2. Edit textarea. 3. Click Save. 4. Reload page. |
| **Expected** | PUT request sent with card content. Card preserved on reload (fetched from API). |
| **Edge cases** | Empty card → allowed (save empty string). API error → error banner. |

#### TC-FUNC-17: Dialectic Chat — Submit Query
| Field | Value |
|-------|-------|
| **Steps** | 1. Navigate to Dialectic Chat. 2. Select a peer. 3. Choose reasoning level "medium". 4. Type a question. 5. Press Enter or click "Ask Honcho". |
| **Expected** | Button shows "Thinking" with bouncing dots. Response appears in card. Copy button works. Peer selector populated from store. Reasoning level segmented control updates active state. |
| **Edge cases** | No query → button disabled. API error → error banner. Enter key with Shift+Enter → should not submit (no multi-line planned, but worth testing). Empty peer selection → defaults to "hermes". |

#### TC-FUNC-18: Search — Semantic Search
| Field | Value |
|-------|-------|
| **Steps** | 1. Navigate to Search. 2. Type a query. 3. Press Enter or Search. 4. Observe results. |
| **Expected** | Loading skeletons during fetch. Results show as cards with ID, peer/session links, highlighted terms. "No results" when empty. |
| **Edge cases** | Special characters in query → escaped properly in highlight regex. API error → error banner. Very long content → reasonable card height (no overflow). |

#### TC-FUNC-19: Monitoring — Auto-Refresh
| Field | Value |
|-------|-------|
| **Steps** | 1. Navigate to Monitoring. 2. Observe KPI values. 3. Wait 15 seconds. 4. Observe values update. |
| **Expected** | Values update every 15s (queue) and 30s (health) without full page reload. "Last updated" timestamp changes. Progress bar animates smoothly. |
| **Edge cases** | Tab hidden → polling stops. Tab visible again → polling resumes. API error → stale data retained, error banner shown, backoff interval doubles. Manual Refresh button immediately fetches. |

#### TC-FUNC-20: Monitoring — Manual Refresh
| Field | Value |
|-------|-------|
| **Steps** | 1. On Monitoring page, click "Refresh" banner. |
| **Expected** | Both queue and health fetch immediately. Timer resets. Loading state visible briefly. |
| **Edge cases** | Click while already loading → no duplicate requests. Click during error → resets backoff. |

#### TC-FUNC-21: Direct URL Access (Deep Links)
| Field | Value |
|-------|-------|
| **Steps** | 1. Navigate directly to `/peers`, `/sessions`, `/chat`, `/search`, `/monitoring`. 2. Navigate to `/peers/some-peer-id`. 3. Navigate to `/nonexistent`. |
| **Expected** | All valid routes render correctly from direct URL. SPA handles routing client-side. Invalid route → shows fallback "Page: /nonexistent" content. |
| **Edge cases** | Direct URL with hash → handled. Direct URL with query params → handled or ignored. |

#### TC-FUNC-22: Log Tail Page
| Field | Value |
|-------|-------|
| **Steps** | 1. Click "Log Tail" in sidebar. |
| **Expected** | Full page navigation to `/logs` (not SPA route). Separate HTML page loads. SSE connects to log sidecar. Logs stream in real-time. |
| **Edge cases** | SSE connection drops → should reconnect. No log sidecar → graceful error. Very high log volume → should not freeze browser (virtual scroll or truncation needed). |

---

### 3.2 Visual & Layout Testing

#### TC-VIS-01: Dark Mode Color Palette
| Field | Value |
|-------|-------|
| **Steps** | 1. Enable dark mode. 2. Inspect all UI elements with browser dev tools. 3. Verify CSS custom property values. |
| **Expected** | Background: `#0F172A` (slate-900). Surface/card: `#1E293B` (slate-800). Border: `#334155` (slate-700). Text: `#F1F5F9` (slate-100). Muted: `#94A3B8` (slate-400). Accent: `#FBBF24` (amber-400). Success: `#10B981`. Danger: `#EF4444`. Warning: `#F59E0B`. Info: `#0EA5E9`. |

#### TC-VIS-02: Light Mode Color Palette
| Field | Value |
|-------|-------|
| **Steps** | 1. Toggle to light mode. 2. Verify all elements. |
| **Expected** | Background: `#FAFAF9` (zinc-50). Card: `#FFFFFF`. Foreground: `#0F172A` (slate-900). Muted foreground: `#64748B` (slate-500). Accent: `#D97706` (amber-600). Border: `#E2E8F0` (slate-200). |
| **Edge cases** | Ensure no elements remain dark-themed. Muted text on light bg must meet 4.5:1 contrast. |

#### TC-VIS-03: Responsive — 320px (iPhone SE)
| Field | Value |
|-------|-------|
| **Steps** | 1. Set viewport to 320×568. 2. Load every page. |
| **Expected** | No horizontal scroll. Tables convert to scrollable or stacked layout. Stat cards in single column. Search input full-width. Buttons readable and tappable. Sidebar collapsed (hamburger). |
| **Edge cases** | Very long peer IDs → truncated with ellipsis. Table with many columns → horizontal scroll container. |

#### TC-VIS-04: Responsive — 768px (iPad)
| Field | Value |
|-------|-------|
| **Steps** | 1. Set viewport to 768×1024. 2. Load every page. |
| **Expected** | 2-column KPI grids. Tables visible with normal layout. Sidebar visible but may be narrow. Modals centered. |
| **Edge cases** | Portrait vs landscape → layout adapts. Touch targets adequate. |

#### TC-VIS-05: Responsive — 1024px (Laptop)
| Field | Value |
|-------|-------|
| **Steps** | 1. Set viewport to 1024×768. 2. Load every page. |
| **Expected** | Full sidebar visible (w-64). 3-column KPI grids. Normal table layout. Max content width 6xl (≈1152px). |

#### TC-VIS-06: Responsive — 1440px+ (Desktop)
| Field | Value |
|-------|-------|
| **Steps** | 1. Set viewport to 1440×900 and 1920×1080. 2. Load every page. |
| **Expected** | Identical to 1024px — content max-width prevents excessive centering but gets adequate padding. No layout breaks. |

#### TC-VIS-07: Typography
| Field | Value |
|-------|-------|
| **Steps** | 1. Verify font-family on body is Inter (or system-ui fallback). 2. Verify base font-size 14px. 3. Verify line-height 1.5. |
| **Expected** | Inter font loaded from Google Fonts with `font-display: swap`. H1: `text-2xl font-bold` (24px). H2: `font-semibold` on card headers. Body: `text-sm` (14px). Muted: `text-muted-foreground`. Monospace: `font-mono text-xs` on IDs. |

#### TC-VIS-08: Hover States
| Field | Value |
|-------|-------|
| **Expected (with motion ON)** | Nav links: background lighten + 0.5s background transition. Table rows: subtle bg change on hover. Stat cards: `hover:shadow-md`. Delete button: opacity change. Copy button: color change. Buttons: `hover:opacity-90`. |

#### TC-VIS-09: Focus States
| Field | Value |
|-------|-------|
| **Steps** | 1. Tab through all interactive elements. |
| **Expected** | Every focusable element shows amber `focus-visible` ring (2px solid, 2px offset). Ring visible on buttons, inputs, links, selects, textareas. Not visible on mouse click (only keyboard). |

#### TC-VIS-10: Active/Press States
| Field | Value |
|-------|-------|
| **Expected** | Buttons: `active:opacity-80` or similar. Segmented control active: `.bg-primary.text-primary-foreground`. Active nav link: left border + background + bold. |

#### TC-VIS-11: Loading Skeleton States
| Field | Value |
|-------|-------|
| **Steps** | 1. Throttle network to Slow 3G. 2. Load any page with data. |
| **Expected** | Skeleton placeholders visible during fetch (shimmer animation). No white screen or layout shift. Skeleton dimensions approximate actual content. |

#### TC-VIS-12: Sidebar Collapse/Expand
| Field | Value |
|-------|-------|
| **Steps** | 1. Click × to collapse sidebar. 2. Verify ☰ button appears. 3. Click ☰ to expand. |
| **Expected** | Sidebar smoothly hides (or instantly if reduced motion). ☰ button at `absolute top-3 left-3 z-50`. Content area expands to full width. Re-expand restores sidebar. |

#### TC-VIS-13: Error Banner Appearance
| Field | Value |
|-------|-------|
| **Steps** | 1. Trigger an API error. |
| **Expected** | Red/destructive banner at top of content area: `bg-destructive/10 text-destructive`. Contains ⚠ + error message + dismiss ✕ button. Full-width, border-bottom. `role="alert"` (SvelteKit). |

#### TC-VIS-14: Delete Confirmation Modal
| Field | Value |
|-------|-------|
| **Steps** | 1. Click Delete on a peer. |
| **Expected** | Modal centered. Backdrop: `bg-black/40 backdrop-blur-sm`. Card: `bg-card border-border rounded-lg shadow-xl`. Peer ID in `<code>` element. Cancel + Delete buttons right-aligned. Click outside → closes. |

#### TC-VIS-15: Table Styling
| Field | Value |
|-------|-------|
| **Expected** | `w-full text-sm`. Header: `bg-muted text-muted-foreground text-xs uppercase tracking-wider`. Rows: `divide-y divide-border`. Hover: `hover:bg-muted/50`. Cells: `px-4 py-3`. IDs: `font-mono text-xs`. |

#### TC-VIS-16: Badge Styling
| Field | Value |
|-------|-------|
| **Expected** | Success: `bg-success/10 text-success`. Active: green dot + `bg-success/10`. Inactive: muted dot + `bg-muted`. Metadata count: `bg-secondary text-secondary-foreground`. |

#### TC-VIS-17: Print Styles
| Field | Value |
|-------|-------|
| **Steps** | 1. Open print preview (Ctrl+P). |
| **Expected** | *(Not currently implemented)*. Sidebar hidden. Backgrounds white. Colors dark for readability. Tables not cut off. No interactive elements visible. |

---

### 3.3 Performance Testing

#### TC-PERF-01: Lighthouse Scores
| Field | Value |
|-------|-------|
| **Tool** | Lighthouse CLI: `lighthouse http://localhost:3000 --output=json --only-categories=performance,accessibility,best-practices,seo` |
| **Expected** | Performance ≥ 90. Accessibility ≥ 95. Best Practices ≥ 95. SEO ≥ 90 (meta tags, viewport). |
| **Actions if < 90** | Fix render-blocking resources, add missing meta tags, improve contrast. |

#### TC-PERF-02: Largest Contentful Paint (LCP)
| Field | Value |
|-------|-------|
| **Expected** | LCP < 2.5s on LAN. Primary content (stat cards, page title) renders within first paint. |
| **Measurement** | Lighthouse or Chrome DevTools Performance tab. |

#### TC-PERF-03: First Input Delay (FID) / Interaction to Next Paint (INP)
| Field | Value |
|-------|-------|
| **Expected** | FID < 100ms. INP < 200ms. No long tasks blocking main thread. |
| **Measurement** | Lighthouse or Chrome DevTools. |

#### TC-PERF-04: Bundle Size Analysis
| Field | Value |
|-------|-------|
| **Steps** | 1. Run `pnpm build`. 2. Inspect `build/` output. |
| **Expected** | Total initial bundle < 50KB gzipped. Route-level code splitting — each page loads only its JS/CSS. No vendor bloat (no UI library). SvelteKit runtime minimal. |
| **Measurement** | `du -sh build/` or Vite build analyzer. |

#### TC-PERF-05: Asset Loading
| Field | Value |
|-------|-------|
| **Steps** | 1. Open Network tab. 2. Load dashboard. |
| **Expected** | Inter font loaded with `preconnect` and `font-display: swap`. CSS loaded in `<head>`. JS module loaded deferred. No blocking resources. API calls in parallel. |

#### TC-PERF-06: Memory Leaks (Long Session)
| Field | Value |
|-------|-------|
| **Steps** | 1. Leave dashboard open for 30 minutes on Monitoring page. 2. Check memory usage. |
| **Expected** | Memory does not grow unboundedly. `setInterval` cleaned up on navigation. Event listeners removed. No detached DOM nodes from Svelte components. |
| **Measurement** | Chrome DevTools Memory tab → take heap snapshots at 0min and 30min. |

#### TC-PERF-07: Auto-Refresh Network Usage
| Field | Value |
|-------|-------|
| **Steps** | 1. Open Monitoring page. 2. Monitor Network tab for 2 minutes. |
| **Expected** | Queue status fetched every 15s (8 requests in 2 min). Health fetched every 30s (4 requests). Responses are small JSON (< 2KB each). Total << 50KB in 2 minutes. |

---

### 3.4 Cross-Browser & Device Testing

#### TC-XBR-01: Chrome Desktop
| Field | Value |
|-------|-------|
| **Expected** | All functional and visual tests pass. CSS custom properties work. `$state`/`$derived` runes work. Inter font renders. SVG icons display. Fetch API works. Clipboard API works. |

#### TC-XBR-02: Firefox Desktop
| Field | Value |
|-------|-------|
| **Expected** | Same as Chrome. Verify: `backdrop-filter: blur()` (supported). `<datalist>` behavior. `<details>`/`summary` if used. `font-display: swap`. |

#### TC-XBR-03: Chrome Android (Mobile)
| Field | Value |
|-------|-------|
| **Expected** | Touch targets ≥ 44×44px. Tap to navigate works. No hover states stuck after tap. Virtual keyboard doesn't break layout. Scroll works in message timeline. |

#### TC-XBR-04: Safari iOS (Mobile)
| Field | Value |
|-------|-------|
| **Expected** | Same as Chrome iOS. Verify: `-webkit-font-smoothing`. `-webkit-tap-highlight-color`. Body scroll bounce handled. Input zoom on focus (font-size ≥ 16px prevents auto-zoom). |

#### TC-XBR-05: Keyboard Navigation Consistency
| Field | Value |
|-------|-------|
| **Steps** | 1. Unplug mouse. 2. Navigate entire dashboard with keyboard only. |
| **Expected** | Tab moves focus forward. Shift+Tab backward. Enter activates buttons/links. Escape closes modals (if implemented). Space activates buttons. Arrow keys in `<select>` elements. Skip-to-content link (when implemented) appears on first Tab. |

#### TC-XBR-06: Touch Gestures
| Field | Value |
|-------|-------|
| **Steps** | 1. On mobile viewport/device. 2. Swipe to scroll message timeline. 3. Long-press on peer ID. 4. Pinch-to-zoom (should be disabled). |
| **Expected** | Scroll works smoothly in scrollable regions. Long-press shows context menu (copy link). Pinch-to-zoom disabled (`viewport` meta). Tap-hamburger to open sidebar. |

#### TC-XBR-07: SVG Rendering
| Field | Value |
|-------|-------|
| **Steps** | 1. Inspect all SVG icons (theme toggle, motion toggle, copy, checkmark). 2. Verify in all browsers. |
| **Expected** | SVGs render at correct size (16×16 or 12×12). Stroke uses `currentColor`. No pixelation. Hidden SVGs in conditional blocks don't cause flash. |

#### TC-XBR-08: Form Input Behavior
| Field | Value |
|-------|-------|
| **Expected** | Date inputs: no native date picker (not used). Number inputs: not used. Autofill: neutral styling. Number spinners: not applicable. Select dropdowns: native styling across browsers. Textarea: resizable vertically only (or not resizable). |

#### TC-XBR-09: `<datalist>` Cross-Browser
| Field | Value |
|-------|-------|
| **Steps** | 1. In Session Detail, focus Peer ID input. 2. Type partial peer ID. |
| **Expected** | Chrome/Firefox: Shows dropdown with matching options. Safari: May not show full datalist dropdown but still allows typeahead. Verify graceful degradation. |

---

### 3.5 Edge Cases & Error Handling

#### TC-EDGE-01: API Returns 500
| Field | Value |
|-------|-------|
| **Steps** | 1. Mock/configure Honcho API to return 500 on `/v3/workspaces/{id}/peers/list`. 2. Navigate to Peers page. |
| **Expected** | Error banner shows "API 500: {response body}". Page shows empty state or "No peers yet" (graceful). No white screen. Retry possible by navigating away and back. |

#### TC-EDGE-02: API Returns 404
| Field | Value |
|-------|-------|
| **Steps** | 1. Direct-navigate to `/peers/nonexistent-peer-id`. |
| **Expected** | Peer detail page shows "🔍 Peer not found" with back link. Error banner may or may not appear (depending on whether 404 is caught). No crash. |

#### TC-EDGE-03: API Returns Malformed JSON
| Field | Value |
|-------|-------|
| **Steps** | 1. Mock API to return `{ broken json`. 2. Load any page. |
| **Expected** | `JSON.parse` fails → caught by `.catch()` or `res.json()` error. Error banner shows parse error message. No crash. Page remains usable. |

#### TC-EDGE-04: API Returns Empty Response
| Field | Value |
|-------|-------|
| **Steps** | 1. Mock API to return empty body with 200. |
| **Expected** | No crash. Empty list shown. "0 peers" / "0 sessions" stat cards. No "undefined" in UI. |

#### TC-EDGE-05: Network Disconnect (Offline)
| Field | Value |
|-------|-------|
| **Steps** | 1. Load dashboard. 2. Disconnect network (DevTools → Offline). 3. Try to navigate or refresh. |
| **Expected** | New API calls fail → `catch` block fires → error banner "API failed to fetch". Existing data remains visible. Reconnect → next auto-refresh succeeds. |

#### TC-EDGE-06: API Recovery After Failure
| Field | Value |
|-------|-------|
| **Steps** | 1. Start with API down. 2. Load page → error. 3. Bring API up. 4. Wait for auto-refresh. |
| **Expected** | After backoff interval, next successful fetch clears error. Data loads. Stale data replaced. Backoff resets to normal interval. |

#### TC-EDGE-07: Very Large Peer List (1000+ peers)
| Field | Value |
|-------|-------|
| **Steps** | 1. Configure API to return 1000+ peers. 2. Navigate to Peers. 3. Search/filter. |
| **Expected** | Page loads without freezing. Client-side search works on full list. Pagination needed (currently loads all at once). Without pagination: may be slow on low-end devices. |
| **Recommendation** | Implement API-side pagination + "Load more" or infinite scroll. |

#### TC-EDGE-08: Very Large Session Message Count (500+ messages)
| Field | Value |
|-------|-------|
| **Steps** | 1. Open session with 500+ messages. |
| **Expected** | Currently loads 200 messages (API limit). More not shown — consider "Load more" for older messages. Page renders without freezing. Scroll position maintained. |

#### TC-EDGE-09: Concurrent Workspace Changes
| Field | Value |
|-------|-------|
| **Steps** | 1. Open two tabs with different workspaces selected. 2. Change workspace in Tab 1. 3. Observe Tab 2. |
| **Expected** | localStorage sync via `storage` event: Tab 2 updates workspace selector. Or: Tab 2 keeps old workspace until navigation. No crash. |

#### TC-EDGE-10: Rapid Navigation
| Field | Value |
|-------|-------|
| **Steps** | 1. Rapidly click sidebar links (Overview → Peers → Sessions → Overview) within 1 second. |
| **Expected** | No race conditions. Last-clicked page renders correctly. No duplicate API calls. Previous in-flight requests cancelled or ignored. |

#### TC-EDGE-11: Simultaneous API Errors on Monitoring
| Field | Value |
|-------|-------|
| **Steps** | 1. On Monitoring, make both queue AND health endpoints fail. |
| **Expected** | Two separate error indicators. Queue error banner shown. Health KPI shows "● Unreachable". Both back off independently. |

#### TC-EDGE-12: Health Endpoint 404 (Current Bug)
| Field | Value |
|-------|-------|
| **Steps** | 1. Load Overview or Monitoring. |
| **Expected (current)** | Health shows "● Down" — misleading since API is working. |
| **Root cause** | nginx rewrites `/api/health` → `/health` (stripping `/api` prefix), but Honcho API doesn't have a `/health` endpoint. The health check should be at `/v3/health` or nginx needs a separate `location /api/health` block. |

#### TC-EDGE-13: localStorage Corruption
| Field | Value |
|-------|-------|
| **Steps** | 1. Set `honcho_theme` to `"invalid"` in localStorage. 2. Reload. |
| **Expected** | Dashboard handles gracefully — falls back to system default. No crash. |

#### TC-EDGE-14: localStorage Full
| Field | Value |
|-------|-------|
| **Steps** | 1. Fill localStorage to quota. 2. Toggle theme. |
| **Expected** | `localStorage.setItem` throws → caught or ignored. Theme change applies in-memory but doesn't persist. No crash. |

#### TC-EDGE-15: Special Characters in Peer IDs
| Field | Value |
|-------|-------|
| **Steps** | 1. Create peer with ID containing `<script>alert(1)</script>`. 2. View in dashboard. |
| **Expected** | ID displayed as literal text (escaped). No script execution. Svelte's `{expression}` auto-escapes. `{@html}` not used for peer IDs. |

#### TC-EDGE-16: XSS via API Response
| Field | Value |
|-------|-------|
| **Steps** | 1. API returns `<img src=x onerror=alert(1)>` in peer name. 2. View in dashboard. |
| **Expected** | Svelte auto-escapes in `{expression}` blocks. No script execution. Only `{@html formatResponse(response)}` in Chat is a potential vector — but API is trusted in LAN deployment. |

#### TC-EDGE-17: Session Timeout / Token Expiry
| Field | Value |
|-------|-------|
| **Expected** | Not currently applicable (no auth). When auth is added: 401 responses should redirect to login or show re-auth prompt. |

#### TC-EDGE-18: Browser Zoom (200%)
| Field | Value |
|-------|-------|
| **Steps** | 1. Zoom browser to 200%. 2. Navigate all pages. |
| **Expected** | No layout breaks. Text remains readable. Buttons accessible. No horizontal scroll on main content. |

#### TC-EDGE-19: Reduced Motion System Preference
| Field | Value |
|-------|-------|
| **Steps** | 1. Set OS to "Reduce motion" (macOS: System Preferences → Accessibility → Display → Reduce motion). 2. Load dashboard. |
| **Expected** | Dashboard detects `prefers-reduced-motion: reduce` on load. All transitions disabled. Skeleton shimmer animation disabled. Bouncing dots in chat disabled. |

#### TC-EDGE-20: Print Page
| Field | Value |
|-------|-------|
| **Steps** | 1. Load any page. 2. Ctrl+P. |
| **Expected** | *(Not implemented)*. Sidebar should be hidden. Backgrounds white. No interactive elements. Tables not truncated. |

---

## 4. Manual Exploratory Testing Checklist <a name="4-checklist"></a>

Use this checklist for ad-hoc testing sessions. Check off each item after verification.

### Navigation & Routing
- [ ] All 7 sidebar links work (Overview, Peers, Sessions, Chat, Search, Monitoring, Log Tail)
- [ ] Active state highlights correct nav item
- [ ] Browser back/forward works between all pages
- [ ] Direct URL access works for all routes
- [ ] 404/fallback for unknown routes
- [ ] Log Tail does full page navigation (not SPA)
- [ ] Sidebar collapse/expand works
- [ ] Sidebar collapse state persists (or resets — document behavior)

### Data Loading
- [ ] Overview loads all 4 stat cards with correct values
- [ ] Peers page loads and displays table
- [ ] Sessions page loads and displays table
- [ ] Peer detail loads with correct tab content
- [ ] Session detail loads messages
- [ ] Monitoring auto-refreshes (observe 2 cycles)
- [ ] Search returns results for valid query
- [ ] Chat returns response for valid query

### Forms & Interactions
- [ ] Theme toggle switches dark ↔ light
- [ ] Motion toggle disables transitions
- [ ] Workspace selector changes data
- [ ] Peer search filters correctly
- [ ] Session search filters correctly
- [ ] Session sort toggles direction
- [ ] Delete peer shows modal, cancel works, confirm deletes
- [ ] Copy peer ID works
- [ ] Add message in session detail works
- [ ] Chat submit with Enter key works
- [ ] Chat reasoning level selector works
- [ ] Peer detail tab switching works
- [ ] Save peer card works

### Error Handling
- [ ] API 500 shows error banner
- [ ] API timeout shows error banner
- [ ] Offline shows error banner
- [ ] Error banner dismiss button works
- [ ] Stale data retained on refresh failure
- [ ] Monitoring error backoff works (observe 3 failures)

### Responsive
- [ ] 320px: No horizontal scroll, usable
- [ ] 768px: 2-column grids, tables visible
- [ ] 1024px: Full sidebar, 3-column grids
- [ ] 1440px+: Max-width content, no layout break

### Accessibility
- [ ] Tab order is logical
- [ ] Focus ring visible on all interactive elements
- [ ] Icon buttons have aria-labels
- [ ] Error banner has role="alert"
- [ ] Auto-updating regions have aria-live
- [ ] Color contrast readable in dark mode
- [ ] Color contrast readable in light mode

### Cross-Browser
- [ ] Chrome desktop: all features work
- [ ] Firefox desktop: all features work
- [ ] Chrome mobile (or DevTools mobile): touch works
- [ ] Safari (if available): no rendering issues

---

## 5. Suggested Automation (Playwright) <a name="5-automation"></a>

Below are recommended Playwright test suites for key paths. These are described as test specifications, not actual code.

### Suite 1: Critical Path (Smoke Test)

**File:** `tests/smoke.spec.ts`

```
Test: "Dashboard loads and shows data"
  1. Navigate to base URL
  2. Wait for networkidle
  3. Assert: h1 "Dashboard" visible
  4. Assert: 4 stat cards visible with numeric values
  5. Assert: "Recent Sessions" heading visible
  6. Assert: sidebar has 7 nav links

Test: "Navigate to all pages"
  For each nav link in [Peers, Sessions, Chat, Search, Monitoring]:
    1. Click nav link
    2. Wait for networkidle
    3. Assert: URL matches expected path
    4. Assert: page heading visible
    5. Assert: no error banner visible (unless API down)

Test: "Theme toggle"
  1. Get initial theme class on <html>
  2. Click theme toggle button
  3. Assert: theme class changed
  4. Reload page
  5. Assert: theme persisted

Test: "Workspace selector"
  1. Click workspace selector
  2. Select different workspace (if multiple exist)
  3. Wait for networkidle
  4. Assert: stat cards updated
```

### Suite 2: Peers CRUD

**File:** `tests/peers.spec.ts`

```
Test: "Peers page loads with data"
  1. Navigate to /peers
  2. Wait for networkidle
  3. Assert: "Peers" heading visible
  4. Assert: table has rows
  5. Assert: peer count matches API

Test: "Search filters peers"
  1. Navigate to /peers
  2. Type partial peer ID in search
  3. Assert: filtered rows match search term
  4. Click clear button
  5. Assert: all peers visible again

Test: "Delete peer flow"
  1. Navigate to /peers
  2. Click Delete on first peer
  3. Assert: modal visible with peer ID
  4. Click Cancel
  5. Assert: modal hidden, peer still listed
  6. Click Delete again
  7. Click Confirm Delete
  8. Wait for networkidle
  9. Assert: peer removed from list

Test: "Copy peer ID"
  1. Navigate to /peers
  2. Click copy button on first peer
  3. Assert: checkmark icon visible (clipboard may not be accessible in test)
```

### Suite 3: Sessions

**File:** `tests/sessions.spec.ts`

```
Test: "Sessions page loads"
  1. Navigate to /sessions
  2. Assert: table with session rows
  3. Assert: status badges present

Test: "Sort by date"
  1. Navigate to /sessions
  2. Click "Created" header
  3. Assert: sort indicator changes
  4. Click again
  5. Assert: sort indicator toggles

Test: "Session detail loads"
  1. Navigate to /sessions
  2. Click first session ID link
  3. Assert: session detail page with message timeline
  4. Assert: "Back to Sessions" link works

Test: "Add message"
  1. Navigate to session detail
  2. Enter peer ID
  3. Enter message content
  4. Click Send
  5. Wait for networkidle
  6. Assert: new message appears in timeline
```

### Suite 4: Monitoring & Auto-Refresh

**File:** `tests/monitoring.spec.ts`

```
Test: "Monitoring page loads"
  1. Navigate to /monitoring
  2. Assert: 3 KPI cards visible
  3. Assert: Deriver Queue section visible
  4. Assert: "Last updated" timestamp visible

Test: "Auto-refresh updates data"
  1. Navigate to /monitoring
  2. Record initial "Last updated" time
  3. Wait 16 seconds (queue refresh interval)
  4. Assert: "Last updated" time changed

Test: "Manual refresh"
  1. Navigate to /monitoring
  2. Click Refresh button
  3. Wait for networkidle
  4. Assert: "Last updated" time updated

Test: "Error handling"
  1. Mock queue endpoint to return 500
  2. Navigate to /monitoring
  3. Assert: error banner visible
  4. Assert: stale data retained (if previously loaded)
  5. Restore mock
  6. Wait for next refresh
  7. Assert: error cleared, data loaded
```

### Suite 5: Chat

**File:** `tests/chat.spec.ts`

```
Test: "Chat page loads"
  1. Navigate to /chat
  2. Assert: "Dialectic Chat" heading
  3. Assert: peer selector visible
  4. Assert: reasoning level control visible
  5. Assert: input field and Ask button

Test: "Submit query"
  1. Navigate to /chat
  2. Type query "What are this peer's preferences?"
  3. Click "Ask Honcho"
  4. Assert: loading state (bouncing dots + "Thinking")
  5. Wait for response (timeout 30s)
  6. Assert: response card visible
  7. Assert: copy button works

Test: "Reasoning level selector"
  1. Navigate to /chat
  2. Click "high" in reasoning control
  3. Assert: "high" button has active styling
  4. Submit query
  5. Assert: API called with reasoning_level: "high"
```

### Suite 6: Responsive

**File:** `tests/responsive.spec.ts`

```
Test: "Mobile layout (375px)"
  1. Set viewport to 375×667
  2. Navigate to /
  3. Assert: sidebar collapsed (hamburger visible)
  4. Assert: stat cards single column
  5. Assert: no horizontal scroll

Test: "Tablet layout (768px)"
  1. Set viewport to 768×1024
  2. Navigate to /monitoring
  3. Assert: KPI cards in 2-3 columns
  4. Assert: tables visible

Test: "Desktop layout (1440px)"
  1. Set viewport to 1440×900
  2. Navigate to /
  3. Assert: sidebar visible
  4. Assert: content max-width applied
```

### Suite 7: Error Scenarios

**File:** `tests/errors.spec.ts`

```
Test: "API 500 on peers"
  1. Mock /v3/workspaces/*/peers/list to return 500
  2. Navigate to /peers
  3. Assert: error banner visible with "API 500"
  4. Assert: no white screen

Test: "Network offline"
  1. Set context to offline
  2. Navigate to /peers
  3. Assert: error banner with fetch error
  4. Set context to online
  5. Navigate away and back
  6. Assert: data loads

Test: "Malformed JSON"
  1. Mock endpoint to return "not json"
  2. Navigate to affected page
  3. Assert: error banner visible
  4. Assert: no crash
```

### Playwright Configuration Recommendations

```
// playwright.config.ts (specification, not code)
- baseURL: process.env.DASHBOARD_URL || 'http://localhost:3000'
- timeout: 30000 (API calls may be slow)
- retries: 2 (for flaky network tests)
- projects:
    - chromium-desktop
    - firefox-desktop
    - webkit (Safari, if available)
    - mobile-chrome (375×667)
    - mobile-safari (390×844)
- reporter: html + junit
- webServer: optional — start dashboard before tests
```

---

## Appendix A: Known Issues

| ID | Issue | Severity | Fix |
|----|-------|----------|-----|
| BUG-01 | Health endpoint returns 404 — shows "● Down" even when API is healthy | Medium | Fix nginx config: add `location /api/health` or use `/v3/health` |
| BUG-02 | Peer column in Recent Sessions table shows "—" (all rows) | Low | `row()` function uses `s.peer_id` but session items may not have this field. Check API response shape. |
| BUG-03 | Session detail message alignment heuristic is fragile (`peer_id === 'user-default-hermes-agent'`) | Low | Need a reliable way to distinguish user vs agent messages (e.g., `metadata.role` field) |
| BUG-04 | Chat page bypasses HonchoClient, uses raw fetch directly | Low | Refactor to use `client.peerChat()` for consistency and error handling |
| BUG-05 | Delete modal doesn't close on Escape key | Low | Add `keydown` listener for Escape |
| BUG-06 | No pagination on peers/sessions lists — loads all at once | Medium | Implement API-side pagination for large datasets |
| BUG-07 | SvelteKit `+page.svelte` (Overview) is a placeholder — not yet implemented | High | The Overview page in SvelteKit is just "Hello from SvelteKit!" — needs full implementation |
| BUG-08 | No `role="alert"` on error banner in vanilla JS version | Low | Add `role="alert"` attribute |

## Appendix B: API Endpoint Coverage Matrix

| Endpoint | HonchoClient Method | UI Page | CRUD |
|----------|-------------------|---------|------|
| `POST /v3/workspaces/list` | `listWorkspaces()` | Workspace selector | R |
| `POST /v3/workspaces/{id}/peers/list` | `listPeers()` | Peers | R |
| `GET /v3/workspaces/{id}/peers/{pid}` | `getPeer()` | Peer detail | R |
| `POST /v3/workspaces/{id}/peers` | `createPeer()` | (not in UI) | C |
| `PUT /v3/workspaces/{id}/peers/{pid}` | `updatePeer()` | (not in UI) | U |
| `DELETE /v3/workspaces/{id}/peers/{pid}` | `deletePeer()` | Peers (delete) | D |
| `GET /v3/workspaces/{id}/peers/{pid}/card` | `getPeerCard()` | Peer detail | R |
| `PUT /v3/workspaces/{id}/peers/{pid}/card` | `setPeerCard()` | Peer detail | U |
| `POST /v3/workspaces/{id}/peers/{pid}/representation` | `getPeerRepresentation()` | Peer detail | R |
| `POST /v3/workspaces/{id}/peers/{pid}/chat` | `peerChat()` | Chat | R |
| `POST /v3/workspaces/{id}/sessions/list` | `listSessions()` | Sessions | R |
| `GET /v3/workspaces/{id}/sessions/{sid}` | `getSession()` | Session detail | R |
| `POST /v3/workspaces/{id}/sessions/{sid}/messages/list` | `getSessionMessages()` | Session detail | R |
| `POST /v3/workspaces/{id}/sessions/{sid}/messages` | `addMessage()` | Session detail | C |
| `POST /v3/workspaces/{id}/search` | `search()` | Search | R |
| `GET /v3/workspaces/{id}/queue/status` | `getQueueStatus()` | Overview, Monitoring | R |
| `GET /api/health` | `healthCheck()` | Overview, Monitoring | R |

## Appendix C: Design Token Reference

| Token | Dark Value | Light Value | Usage |
|-------|-----------|-------------|-------|
| `--background` | `#0F172A` (slate-900) | `#FAFAF9` (zinc-50) | Page background |
| `--foreground` | `#F1F5F9` (slate-100) | `#0F172A` (slate-900) | Primary text |
| `--card` | `#1E293B` (slate-800) | `#FFFFFF` | Card/surface background |
| `--card-foreground` | `#F1F5F9` | `#0F172A` | Card text |
| `--primary` | `#FBBF24` (amber-400) | `#D97706` (amber-600) | Accent, buttons |
| `--secondary` | `#334155` (slate-700) | `#E2E8F0` (slate-200) | Hover, subtle bg |
| `--muted` | `#1E293B` (slate-800) | `#F1F5F9` (slate-100) | Muted backgrounds |
| `--muted-foreground` | `#94A3B8` (slate-400) | `#64748B` (slate-500) | Secondary text |
| `--border` | `#334155` (slate-700) | `#E2E8F0` (slate-200) | Borders, dividers |
| `--destructive` | `#EF4444` (red-500) | `#EF4444` | Errors, delete |
| `--success` | `#10B981` (emerald-500) | `#10B981` | Success states |
| `--warning` | `#F59E0B` (amber-500) | `#EAB308` (yellow-500) | Warnings, pending |
| `--info` | `#0EA5E9` (sky-500) | `#0EA5E9` | Info states |
| `--ring` | `#FBBF24` (amber-400) | `#D97706` (amber-600) | Focus ring |
| `--radius` | `0.5rem` | `0.5rem` | Border radius |
| `--radius-lg` | `0.75rem` | `0.75rem` | Card radius |
| `--radius-sm` | `0.375rem` | `0.375rem` | Badge radius |

---

*End of document. Total: ~250 test cases across 7 categories.*
