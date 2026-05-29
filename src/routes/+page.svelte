<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { get } from 'svelte/store';
  import { HonchoClient } from '$lib/api/honcho';
  import { workspaceId, workspaces, peers, sessions, error } from '$lib/stores';
  import { autoRefresh } from '$lib/realtime';
  import type { QueueStatus } from '$lib/api/honcho';

  // ── Auto-refresh stores ──────────────────────────────────────
  const QUEUE_INTERVAL = 30_000; // 30 seconds
  const HEALTH_INTERVAL = 30_000; // 30 seconds

  const queueStore = autoRefresh<QueueStatus>(
    () => new HonchoClient(get(workspaceId)).getQueueStatus(),
    QUEUE_INTERVAL
  );

  const healthStore = autoRefresh<{ status: string }>(
    () => new HonchoClient(get(workspaceId)).healthCheck(),
    HEALTH_INTERVAL
  );

  // ── Local state ──────────────────────────────────────────────
  let queueStatus = $state<QueueStatus | null>(null);
  let healthStatus = $state<'ok' | 'error' | 'checking'>('checking');
  let lastUpdated = $state<Date | null>(null);
  let queueError = $state<string | null>(null);
  let healthError = $state<string | null>(null);

  // Subscribe to auto-refresh stores
  const queueUnsub = queueStore.subscribe((val) => {
    queueStatus = val;
    if (val) lastUpdated = new Date();
  });
  const healthUnsub = healthStore.subscribe((val) => {
    healthStatus = val?.status === 'ok' ? 'ok' : 'error';
  });
  const queueErrUnsub = queueStore.error((val) => { queueError = val; });
  const healthErrUnsub = healthStore.error((val) => {
    healthError = val;
    if (val) healthStatus = 'error';
  });

  // ── Lifecycle ────────────────────────────────────────────────
  onMount(async () => {
    const wid = get(workspaceId);
    try {
      const c = new HonchoClient('__temp__');
      const wsPage = await c.listWorkspaces();
      workspaces.set(wsPage.items);
    } catch { /* workspaces optional */ }

    try {
      const c = new HonchoClient(wid);
      const pPage = await c.listPeers();
      peers.set(pPage.items);
    } catch { /* peers optional */ }

    try {
      const c = new HonchoClient(wid);
      const sPage = await c.listSessions();
      sessions.set(sPage.items);
    } catch { /* sessions optional */ }

    queueStore.start();
    healthStore.start();

    const visibilityHandler = () => {
      if (document.hidden) {
        queueStore.stop();
        healthStore.stop();
      } else {
        queueStore.start();
        healthStore.start();
      }
    };
    document.addEventListener('visibilitychange', visibilityHandler);
  });

  onDestroy(() => {
    queueStore.stop();
    healthStore.stop();
    queueUnsub();
    healthUnsub();
    queueErrUnsub();
    healthErrUnsub();
  });

  // ── Derived ──────────────────────────────────────────────────
  const sortedSessions = $derived(
    [...(get(sessions) || [])]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 5)
  );

  const currentWorkspace = $derived(get(workspaceId));

  function timeAgo(date: string) {
    const diff = Date.now() - new Date(date).getTime();
    const secs = Math.floor(diff / 1000);
    if (secs < 60) return 'just now';
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  }

  function statusClass(active: boolean): string {
    return active
      ? 'bg-success/10 text-success'
      : 'bg-muted text-muted-foreground';
  }

  function dotClass(active: boolean): string {
    return active ? 'bg-success' : 'bg-muted-foreground';
  }
</script>

<div class="space-y-4">
  <!-- Header -->
  <div class="flex items-center justify-between">
    <div>
      <h1 class="text-2xl font-bold">Dashboard</h1>
      <p class="text-sm text-muted-foreground mt-1">Workspace: {currentWorkspace}</p>
    </div>
    {#if lastUpdated}
      <span class="text-xs text-muted-foreground" aria-live="polite">
        Updated: {timeAgo(lastUpdated.toISOString())}
      </span>
    {/if}
  </div>

  {#if queueError}
    <div class="bg-destructive/10 text-destructive px-3 py-2 rounded-lg text-sm" role="alert">
      ⚠ {queueError}
    </div>
  {/if}

  <!-- Stat cards -->
  <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-live="polite" aria-atomic="true">
    <div class="bg-card border border-border rounded-lg p-4 hover:shadow-md transition-shadow">
      <div class="text-sm text-muted-foreground">Peers</div>
      <div class="text-2xl font-bold mt-1 text-info">{get(peers).length}</div>
    </div>

    <div class="bg-card border border-border rounded-lg p-4 hover:shadow-md transition-shadow">
      <div class="text-sm text-muted-foreground">Sessions</div>
      <div class="text-2xl font-bold mt-1">{get(sessions).length}</div>
    </div>

    <div class="bg-card border border-border rounded-lg p-4 hover:shadow-md transition-shadow">
      <div class="text-sm text-muted-foreground">Queue</div>
      <div class="text-2xl font-bold mt-1 text-warning">
        {queueStatus ? (queueStatus.pending_work_units ?? '—') : '—'}
      </div>
    </div>

    <div class="bg-card border border-border rounded-lg p-4 hover:shadow-md transition-shadow">
      <div class="text-sm text-muted-foreground">Health</div>
      <div class="text-2xl font-bold mt-1"
        class:text-success={healthStatus === 'ok'}
        class:text-destructive={healthStatus !== 'ok'}>
        {healthStatus === 'checking' ? '● Checking...' : healthStatus === 'ok' ? '● Healthy' : '● Down'}
      </div>
    </div>
  </div>

  <!-- Recent Sessions -->
  <div class="bg-card border border-border rounded-lg overflow-hidden shadow-sm">
    <div class="px-4 py-3 border-b border-border">
      <h2 class="font-semibold">Recent Sessions</h2>
    </div>
    {#if sortedSessions.length === 0}
      <div class="text-center py-12">
        <p class="text-4xl mb-3">💬</p>
        <p class="text-muted-foreground">No sessions yet</p>
      </div>
    {:else}
      <table class="w-full text-sm">
        <thead class="bg-muted text-muted-foreground text-xs uppercase tracking-wider">
          <tr>
            <th class="text-left px-4 py-3 font-semibold">ID</th>
            <th class="text-left px-4 py-3 font-semibold">Peer</th>
            <th class="text-left px-4 py-3 font-semibold">Status</th>
            <th class="text-left px-4 py-3 font-semibold">Created</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          {#each sortedSessions as session (session.id)}
            <tr class="hover:bg-muted/50 transition-colors duration-150">
              <td class="px-4 py-3">
                <a href="/sessions/{session.id}" class="font-mono text-xs hover:text-primary transition-colors truncate max-w-[200px] block">
                  {session.id}
                </a>
              </td>
              <td class="px-4 py-3 text-muted-foreground">
                {session.peer_id || '—'}
              </td>
              <td class="px-4 py-3">
                <span class="inline-flex items-center gap-1.5 text-xs px-2 py-0.5 rounded-full font-medium {statusClass(session.is_active)}">
                  <span class="w-1.5 h-1.5 rounded-full inline-block {dotClass(session.is_active)}"></span>
                  {session.is_active ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td class="px-4 py-3 text-muted-foreground text-xs" title={new Date(session.created_at).toLocaleString()}>
                {timeAgo(session.created_at)}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
</div>
