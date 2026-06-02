# Honcho Dashboard — UI/UX Modernization Plan (2025)

## Design Direction

| Element | Choice | Rationale |
|---------|--------|-----------|
| **Base** | Dark mode first, light mode toggle via `localStorage` | Matches developer tooling convention (VSCode, Linear, Vercel). Prevents eye strain in home-lab setting. |
| **Primary bg** | Slate-900 (`#0F172A`) dark, White (`#FFFFFF`) light | High contrast, modern, pairs with any accent. |
| **Surface / Card** | Slate-800 (`#1E293B`) dark, Slate-50 (`#F8FAFC`) light | Subtle elevation from background. |
| **Accent color** | Amber-400 (`#FBBF24`) | Warm, high contrast on dark bg (WCAG AAA), fits the "Jedi/Owl-Wan" persona, stands out from the typical blue/purple. |
| **Secondary accent** | Sky-500 (`#0EA5E9`) | Semantic blue for links, status, and info — pairs with amber without clashing. |
| **Success / Error** | Emerald-500 / Red-500 | Standard semantic colors, no surprises. |
| **Typography** | **Inter** (variable, Google Fonts) → system-ui → sans-serif | Inter is designed for screens, excellent at 12-14px, widely adopted (GitHub, Figma). Lazy-load w/ `font-display: swap`. |
| **Border radius** | `0.75rem` (cards), `0.5rem` (buttons/inputs), `0.375rem` (badges) | Consistent rounding hierarchy. |
| **Motion** | 150-200ms transitions on hover/focus/expand. Global toggle (`prefers-reduced-motion` + manual toggle in localStorage) to `transition: none`. | Respects system preferences. Manual toggle for users who want snappy UI. |
| **Shadows** | `shadow-lg` on elevated elements (modals, dropdowns), `shadow-sm` on cards | Depth hierarchy without going overboard. |

## Implementation Phases

### Phase 1 — Design Tokens & Dark Mode (1h)
**Files:** `src/app.css`, `src/routes/+layout.svelte`, `src/lib/stores.ts`

- [ ] Refactor `app.css` with new color palette (dark + light), Inter font import, CSS custom properties for spacing/radius/shadow
- [ ] Add dark mode toggle store in `src/lib/stores.ts` (with localStorage persistence + `prefers-color-scheme` detection)
- [ ] Update `+layout.svelte` to apply `.dark` class to `<html>` based on store
- [ ] Add a **theme toggle button** in the sidebar footer (sun/moon icon, no text)
- [ ] Verify dark mode persists across page navigations

### Phase 2 — Typography & Base Layout (30m)
**Files:** `src/app.css`, `src/routes/+layout.svelte`, `src/lib/components/Sidebar.svelte`

- [ ] Import Inter via `<link>` in `app.html` with `font-display: swap`
- [ ] Set `font-family` on `body` to Inter stack
- [ ] Set base font size to 14px (compact, developer-friendly) with 1.5 line-height
- [ ] Increase sidebar width from 15rem to 16rem, add subtle glossy border
- [ ] Adjust main content padding/max-width

### Phase 3 — Motion Toggle (30m)
**Files:** `src/app.css`, `src/lib/stores.ts`, `src/routes/+layout.svelte`

- [ ] Add `reducedMotion` store to `stores.ts` — checks `prefers-reduced-motion`, allows manual override, persists to localStorage
- [ ] Add global CSS class `.no-transitions * { transition: none !important; }` on `<html>` when reduced motion is active
- [ ] Add a **motion toggle** icon button in sidebar footer (next to theme toggle)
- [ ] Apply 150-200ms transitions to: hover states, sidebar collapse, dropdown opens, button presses
- [ ] Test with motion on → smooth. Test with motion off → instant.

### Phase 4 — Component Polish (2h)
**Individual per-feature UX upgrades:** Each is ~20-30 min, independently testable.

#### 4a. Sidebar & Navigation
- [ ] Active nav link: thicker left border accent (amber), subtle bg change
- [ ] Hover: bg-lighten + translate-X(2px) on link (disabled if reduced motion)
- [ ] Workspace selector: style as modern select (not native `<select>`) with chevron icon
- [ ] Collapse button: rotate icon on toggle

#### 4b. Peers Page (`/peers`)
- [ ] Convert table rows to **cards** on mobile, table on desktop (responsive)
- [ ] Peer ID: monospace font + click-to-copy (copy icon on hover)
- [ ] Hover: card lifts (`translateY(-2px)` + shadow increase)
- [ ] Skeleton loading while fetching
- [ ] Search input: debounced 300ms, clearable (× button when has text)
- [ ] Delete button: confirm dialog styled as modern modal with backdrop blur

#### 4c. Sessions Page (`/sessions`)
- [ ] Same card/table responsive pattern as peers
- [ ] Status badge: colored dot + text (green for Active, slate for Inactive)
- [ ] Date column: relative time ("2h ago") with `title` attribute for absolute time
- [ ] Sortable columns? Click header to sort by date (default: newest first)
- [ ] Pagination or infinite scroll with "Load more" button

#### 4d. Session Detail (`/sessions/:id`)
- [ ] Message timeline: speech-bubble layout
  - User messages: aligned right, primary bg (amber tint)
  - Agent messages: aligned left, surface bg
- [ ] Timestamps: small, muted, top-right of each bubble
- [ ] Peer ID badge on each message (monospace, clickable → navigate to peer)
- [ ] Add message form: sticky bottom, auto-grow textarea
- [ ] Loading: skeleton bubbles while messages fetch

#### 4e. Dialectic Chat (`/chat`)
- [ ] Chat-style layout: messages in scrollable container, input fixed at bottom
- [ ] Markdown rendering for response (code blocks, bold, lists)
- [ ] Typing indicator (three dots animation) while Honcho responds
- [ ] Copy response button (clipboard icon)
- [ ] Select reasoning level: styled as segmented control, not native `<select>`

#### 4f. Search (`/search`)
- [ ] Full-page search with results appearing as cards
- [ ] Highlight matched terms in result snippets
- [ ] Keyboard shortcut: `Cmd/Ctrl + K` anywhere to focus search

#### 4g. Monitoring (`/monitoring`)
- [ ] Queue progress bar (completed vs pending, animated fill)
- [ ] Live-updating: auto-poll every 15s using `autoRefresh` helper
  - [ ] Pause polling when tab is hidden (`visibilitychange` listener)
  - [ ] Show "last updated" timestamp below the refresh button
  - [ ] Subtle pulse/glow animation on new data arrival (disabled if reduced motion)
  - [ ] Error backoff: 15s → 30s → 60s on consecutive failures; auto-recovers
- [ ] Session queue table: sortable by pending count (highest first)
- [ ] Mini KPI cards with trend arrows
- [ ] `aria-live="polite"` on queue status and health indicator regions

#### 4h. Dashboard Home (`/`)
- [ ] Stats grid at top: peer count, session count, queue status, health
- [ ] Each stat card: icon + number + description, subtle hover lift
- [ ] Recent sessions: scrolling list with auto-refresh indicator
- [ ] Auto-refresh stats every 30s using `autoRefresh` helper
- [ ] `aria-live="polite"` on stats grid (so screen readers announce changes)
- [ ] Welcome state if no data

### Phase 5 — Accessibility Pass (30m)
- [ ] All interactive elements have visible `:focus-visible` ring (amber, 2px offset)
- [ ] ARIA labels on icon buttons (theme toggle, motion toggle, copy buttons)
- [ ] `role` attributes on interactive regions (nav, main, complementary)
- [ ] Skip-to-content link (visually hidden, shown on focus)
- [ ] Color contrast check against WCAG AA (4.5:1 for text)

### Phase 6 — Responsive Layout (30m)
**Files:** `src/routes/+layout.svelte`, `src/lib/components/Sidebar.svelte`, all page components

- [ ] Sidebar: auto-collapses at `<1024px` (tablet) into a hamburger drawer
- [ ] Tables: horizontal scroll on mobile or convert to stacked cards
- [ ] Modals/dialogs: fullscreen on mobile, centered on desktop
- [ ] Touch targets: all interactive elements ≥ 44×44px
- [ ] Test at 375px (mobile), 768px (tablet), 1280px (desktop)

### Phase 7 — Lighthouse Audit (15m)
- [ ] Run Lighthouse via CLI: `lighthouse http://localhost:3000 --output=json --chrome-flags="--headless" --only-categories=performance,accessibility,best-practices`
- [ ] Log scores
- [ ] Fix any score < 90 (render-blocking resources, missing meta tags, contrast issues)

### Phase 8 — Final Review (15m)
- [ ] Before/after screenshots at `logs/screenshots/before/` and `logs/screenshots/after/`
- [ ] Test all 9 functional features one final time via browser
- [ ] Log final UX grade per feature (1-5)
- [ ] Output final summary

## Kanban Decomposition

If delegated through Kanban, the 8 phases become 8 cards. Optimal execution order:

```
Card 1: Design tokens + dark mode + typography + motion toggle
  └── These are foundational — everything else depends on them

Card 2: Sidebar + navigation polish
  └── Shared component, affects every page view

Card 3: Peers page + Sessions page polish
  └── Similar patterns (table→card, search, hover)

Card 4: Session detail + Dialectic Chat
  └── Message-heavy pages (bubble layout)

Card 5: Search + Monitoring polish
  └── Independent features

Card 6: Dashboard home polish

Card 7: Accessibility + Responsive pass
  └── Must run after all components are updated

Card 8: Lighthouse audit + final review
  └── End-to-end validation
```

Each card creates a buildable (`pnpm build`) and testable artifact. Cards 1-6 can run in parallel if their workers are assigned to different Svelte component files. Cards 7-8 are serial (dependent on prior work).

## Time Estimate

| Phase | Time | Parallelizable |
|-------|------|----------------|
| 1. Design tokens + dark mode | 1h | No (foundational) |
| 2. Typography + base layout | 30m | With 1 |
| 3. Motion toggle | 30m | With 1 |
| 4a. Sidebar/nav | 25m | Yes (with 4b-4h) |
| 4b. Peers page | 25m | Yes |
| 4c. Sessions page | 25m | Yes |
| 4d. Session detail | 30m | Yes |
| 4e. Dialectic chat | 25m | Yes |
| 4f. Search | 15m | Yes |
| 4g. Monitoring | 20m | Yes |
| 4h. Dashboard home | 15m | Yes |
| 5. Accessibility pass | 30m | No (after 4a-4h) |
| 6. Responsive layout | 30m | With 5 |
| 7. Lighthouse audit | 15m | No (after 5-6) |
| 8. Final review | 15m | No |
| **Total** | **~5h 30m** | |

## UX Grade Rubric

| Grade | Meaning | Example |
|-------|---------|---------|
| 1 | '90s relic | Times New Roman, grey boxes, no hover, unstyled tables |
| 2 | Functional but plain | System font, basic spacing, no interactions |
| 3 | Acceptable | Modern font, some hover effects, readable layout |
| 4 | Modern | Full design system, smooth transitions, responsive, accessible |
| 5 | Premium | Animations, micro-interactions, dark mode, copy/export tools, delighters |

**Target for this project: Grade ≥ 4 across all features.**

## Architecture Guardrails

These rules apply to all development on this project. They are non-negotiable.

### Type Safety
- **Never use `as any`.** If the OpenAPI spec doesn't cover a field, extend the type locally:
  ```typescript
  interface SessionQueueInfo {
    pending_work_units: number;
  }
  const pending = (info as SessionQueueInfo).pending_work_units;
  ```
- `src/lib/api/types.ts` is auto-generated — never edit manually
- All component props and store types must reference generated types

### Auto-Refresh Pattern
- Use the `autoRefresh()` helper from `src/lib/realtime.ts` for all polling — never raw `setInterval` in components
- Polling intervals: queue status 15s, health 30s, dashboard stats 30s
- Always pause polling when tab is hidden (`visibilitychange` listener)
- Always show "last updated" timestamp on auto-refreshed views
- On consecutive errors, back off: 15s → 30s → 60s

### Error Handling
- Every page must handle API failures gracefully (no white screens)
- Keep stale data visible on refresh failure; don't null it out
- Use skeleton placeholders (not spinners) for loading states
- Global error banner in root layout for critical failures

### Accessibility
- `aria-label` on all icon-only buttons
- `aria-live="polite"` on auto-updating content regions
- `:focus-visible` ring (amber, 2px offset) on all interactive elements
- Touch targets ≥ 44×44px on mobile
- Respect `prefers-reduced-motion` + manual toggle

### Performance
- Virtualize lists exceeding 100 items (use `svelte-virtual-list`)
- Paginate API calls (peers, sessions, messages)
- Target initial bundle < 50KB gzipped
- Run Lighthouse after any visual changes; fix scores < 90

### Security
- API keys are **never** stored in browser code (`localStorage`, cookies, JS variables)
- Keys are injected at the nginx proxy level only
- Dashboard is LAN-only by default (no public port forwarding)

### Testing
- Unit test all `HonchoClient` methods (mock `fetch`)
- E2E test critical journeys (Playwright): load → navigate → interact → error recovery
- Manual test after every phase: build → deploy → verify in browser

### Code Organization
- Co-locate by feature when a feature exceeds 5 files
- Keep stores in `src/lib/stores.ts` (global) or feature-level `store.ts` (feature-specific)
- Shared UI components in `src/lib/components/ui/`
- Page-specific components in the route directory

## Implementation Strategy

1. **Writes go to `/home/mint/honcho-dashboard/`** (the working source tree)
2. **After each change**: `pnpm build` to regenerate `build/`
3. **Deploy**: Recreate nginx container with new build
4. **Verify**: Navigate browser to each affected page, take screenshots
5. **Commit to plan**: Stick to phases in order. Don't skip Phase 1 even if eager to polish.
6. **Reference `ARCHITECTURE.md`** for data flow, auto-refresh implementation, and deployment details.
