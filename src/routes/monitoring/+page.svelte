<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { get } from 'svelte/store';
  import { HonchoClient } from '$lib/api/honcho';
  import { workspaceId, error } from '$lib/stores';
  import { autoRefresh } from '$lib/realtime';
  import type { components } from '$lib/api/types';

  // Typed session queue info — extracted from OpenAPI SessionQueueStatus schema
  interface SessionQueueInfo {
    session_id: string | null;
    total_work_units: number;
    completed_work_units: number;
    in_progress_work_units: number;
    pending_work_units: number;
  }

  type QueueStatus = components['schemas']['QueueStatus'];

  // ── Auto-refresh stores ──────────────────────────────────────
  const QUEUE_INTERVAL = 15_000; // 15 seconds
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
  onMount(() => {
    queueStore.start();
    healthStore.start();

    // Pause polling when tab is hidden to save resources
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
    document.removeEventListener('visibilitychange', () => {});
  });

  // ── Manual refresh ───────────────────────────────────────────
  async function handleRefresh() {
    error.set(null);
    await Promise.all([queueStore.refresh(), healthStore.refresh()]);
  }

  // ── Derived values ───────────────────────────────────────────
  function sessionCount(): number {
    if (!queueStatus?.sessions) return 0;
    return Object.keys(queueStatus.sessions).length;
  }

  function completionRate(): number {
    if (!queueStatus || queueStatus.total_work_units === 0) return 0;
    return Math.round((queueStatus.completed_work_units / queueStatus.total_work_units) * 100);
  }

  function sortedSessions(): Array<{ id: string; info: SessionQueueInfo }> {
    if (!queueStatus?.sessions) return [];
    return Object.entries(queueStatus.sessions)
      .map(([id, info]) => ({
        id,
        info: info as SessionQueueInfo,
      }))
      .sort((a, b) => b.info.pending_work_units - a.info.pending_work_units);
  }

  function formatTime(date: Date): string {
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
</script>

<div class="space-y-4">
  <div class="flex items-center justify-between">
    <div>
      <h1 class="text-2xl font-bold">Monitoring</h1>
      <p class="text-sm text-muted-foreground mt-1">Honcho API status and Deriver queue</p>
    </div>
    <div class="flex items-center gap-3">
      {#if lastUpdated}
        <span class="text-xs text-muted-foreground" aria-live="polite">
          Last updated: {formatTime(lastUpdated)}
        </span>
      {/if}
      <button
        onclick={handleRefresh}
        class="px-3 py-1.5 text-sm border border-border rounded-md hover:bg-muted transition-colors"
        aria-label="Refresh monitoring data"
      >
        Refresh
      </button>
    </div>
  </div>

  {#if queueError}
    <div class="bg-destructive/10 text-destructive p-3 rounded-lg text-sm" role="alert">
      {queueError}
    </div>
  {/if}

  <!-- KPI cards: aria-live for screen readers on auto-updated content -->
  <div class="grid gap-4 sm:grid-cols-3" aria-live="polite" aria-atomic="true">
    <div class="bg-card border border-border rounded-lg p-4 hover:shadow-md transition-shadow">
      <div class="flex items-center gap-2 text-sm text-muted-foreground">
        <span>API Health</span>
        <span
          class="w-2 h-2 rounded-full inline-block"
          class:bg-success={healthStatus === 'ok'}
          class:bg-destructive={healthStatus !== 'ok'}
        ></span>
      </div>
      <div
        class="text-lg font-bold mt-1"
        class:text-success={healthStatus === 'ok'}
        class:text-destructive={healthStatus !== 'ok'}
      >
        {healthStatus === 'checking' ? 'Checking...' : healthStatus === 'ok' ? '● Healthy' : '● Unreachable'}
      </div>
    </div>

    <div class="bg-card border border-border rounded-lg p-4 hover:shadow-md transition-shadow">
      <div class="text-sm text-muted-foreground">Active Sessions</div>
      <div class="text-lg font-bold mt-1">{sessionCount()}</div>
    </div>

    <div class="bg-card border border-border rounded-lg p-4 hover:shadow-md transition-shadow">
      <div class="text-sm text-muted-foreground">Completion Rate</div>
      <div class="flex items-center gap-3 mt-1">
        <div class="flex-1 bg-muted rounded-full h-2 overflow-hidden">
          <div
            class="h-full bg-primary rounded-full transition-all duration-500"
            style="width: {completionRate()}%"
          ></div>
        </div>
        <span class="text-lg font-bold">{completionRate()}%</span>
      </div>
    </div>
  </div>

  <!-- Queue status -->
  {#if queueStatus}
    <div class="bg-card border border-border rounded-lg p-4">
      <h2 class="font-semibold mb-3">Deriver Queue</h2>
      <div class="grid gap-4 sm:grid-cols-4">
        <div>
          <div class="text-xs text-muted-foreground">Total</div>
          <div class="text-xl font-bold">{queueStatus.total_work_units}</div>
        </div>
        <div>
          <div class="text-xs text-muted-foreground">Completed</div>
          <div class="text-xl font-bold text-success">{queueStatus.completed_work_units}</div>
        </div>
        <div>
          <div class="text-xs text-muted-foreground">In Progress</div>
          <div class="text-xl font-bold text-info">{queueStatus.in_progress_work_units}</div>
        </div>
        <div>
          <div class="text-xs text-muted-foreground">Pending</div>
          <div class="text-xl font-bold text-warning">{queueStatus.pending_work_units}</div>
        </div>
      </div>
    </div>

    <!-- Session queue details (sorted by pending) -->
    {#if queueStatus.sessions && sessionCount() > 0}
      <div class="bg-card border border-border rounded-lg overflow-hidden">
        <div class="p-4 border-b border-border">
          <h2 class="font-semibold">Session Queue Details</h2>
        </div>
        <div class="divide-y divide-border max-h-80 overflow-y-auto">
          {#each sortedSessions() as { id, info }}
            <div class="px-4 py-2 flex items-center justify-between text-sm hover:bg-muted/30 transition-colors">
              <a
                href="/sessions/{id}"
                class="font-mono text-xs hover:text-primary transition-colors truncate max-w-[300px]"
              >
                {id}
              </a>
              <span class="text-xs text-muted-foreground shrink-0 ml-4">
                <span class="font-medium text-warning">{info.pending_work_units}</span> pending
              </span>
            </div>
          {/each}
        </div>
      </div>
    {/if}
  {/if}
</div>
