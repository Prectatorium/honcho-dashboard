import { writable, derived, get } from 'svelte/store';
import { HonchoClient, HonchoError } from '$lib/api/honcho';
import type { Workspace, Peer, Session } from '$lib/api/honcho';

// ── Persistent helpers ───────────────────────────────────

function stored<T>(key: string, defaultVal: T): import('svelte/store').Writable<T> {
  const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  const store = writable<T>(stored !== null ? (JSON.parse(stored) as T) : defaultVal);
  store.subscribe((val) => {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(val));
  });
  return store;
}

// ── Theme (dark / light) ────────────────────────────────

function detectSystemTheme(): 'dark' | 'light' {
  if (typeof window === 'undefined') return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export const theme = stored<'dark' | 'light'>('honcho_theme', detectSystemTheme());

// Keep in sync with system if user hasn't manually toggled
if (typeof window !== 'undefined') {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    const storedPref = localStorage.getItem('honcho_theme');
    if (!storedPref) {
      theme.set(e.matches ? 'dark' : 'light');
    }
  });
}

export function toggleTheme() {
  theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
}

// ── Reduced motion ──────────────────────────────────────

function detectReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const reducedMotion = stored<boolean>('honcho_reduced_motion', detectReducedMotion());

export function toggleMotion() {
  reducedMotion.update((m) => !m);
}

// ── Workspace selection ─────────────────────────────────

export const workspaceId = stored<string>('honcho_workspace_id', 'hermes');

// ── Global state ─────────────────────────────────────────

export const workspaces = writable<Workspace[]>([]);
export const peers = writable<Peer[]>([]);
export const sessions = writable<Session[]>([]);
export const loading = writable<boolean>(false);
export const error = writable<string | null>(null);

// ── Derived client ───────────────────────────────────────

export const client = derived(workspaceId, ($id) => new HonchoClient($id));

// ── Data loading ─────────────────────────────────────────

async function withLoading<T>(fn: () => Promise<T>): Promise<T | null> {
  loading.set(true);
  error.set(null);
  try {
    return await fn();
  } catch (e) {
    const msg =
      e instanceof HonchoError
        ? `API ${e.status}: ${e.body.slice(0, 200)}`
        : e instanceof Error
          ? e.message
          : 'Unknown error';
    error.set(msg);
    return null;
  } finally {
    loading.set(false);
  }
}

export async function loadWorkspaces(): Promise<void> {
  await withLoading(async () => {
    const c = new HonchoClient('__temp__');
    const page = await c.listWorkspaces();
    workspaces.set(page.items);
  });
}

export async function loadPeers(wid?: string): Promise<void> {
  const id = wid ?? get(workspaceId);
  await withLoading(async () => {
    const c = new HonchoClient(id);
    const page = await c.listPeers();
    peers.set(page.items);
  });
}

export async function loadSessions(wid?: string): Promise<void> {
  const id = wid ?? get(workspaceId);
  await withLoading(async () => {
    const c = new HonchoClient(id);
    const page = await c.listSessions();
    sessions.set(page.items);
  });
}
