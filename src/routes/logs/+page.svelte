<script lang="ts">
  import { onMount, onDestroy } from 'svelte';

  // ── Available services ──────────────────────────────────────
  const SERVICES = [
    { id: 'api',      label: 'API',      icon: '⚙️' },
    { id: 'deriver',  label: 'Deriver',  icon: '🧠' },
    { id: 'database', label: 'Database', icon: '🐘' },
    { id: 'redis',    label: 'Redis',    icon: '⚡' },
    { id: 'dashboard',label: 'Dashboard',icon: '📊' },
  ] as const;

  type ServiceId = (typeof SERVICES)[number]['id'];

  // ── State ───────────────────────────────────────────────────
  let currentService = $state<ServiceId>('api');
  let lines = $state<string[]>([]);
  let connected = $state(false);
  let error = $state<string | null>(null);
  let autoScroll = $state(true);
  let searchQuery = $state('');
  let eventSource: EventSource | null = null;
  let logContainer: HTMLDivElement | null = null;
  let lineCount = $state(0);
  const maxLines = 5000;

  // ── SSE connection ──────────────────────────────────────────
  function connect(service: ServiceId) {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }

    lines = [];
    lineCount = 0;
    error = null;
    connected = false;

    const es = new EventSource(`/api/logs/${service}`);
    eventSource = es;

    es.onopen = () => {
      connected = true;
      error = null;
    };

    es.onmessage = (event) => {
      const line = event.data as string;
      lines = [...lines, line];
      lineCount++;

      if (lines.length > maxLines) {
        lines = lines.slice(-maxLines);
      }

      if (autoScroll && logContainer) {
        requestAnimationFrame(() => {
          if (logContainer) {
            logContainer.scrollTop = logContainer.scrollHeight;
          }
        });
      }
    };

    es.onerror = () => {
      connected = false;
      error = 'Connection lost — reconnecting...';
    };
  }

  // ── Lifecycle ───────────────────────────────────────────────
  onMount(() => {
    connect(currentService);
  });

  onDestroy(() => {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
  });

  // ── Service switch ──────────────────────────────────────────
  function switchService(service: ServiceId) {
    currentService = service;
    connect(service);
  }

  // ── Manual reconnect ────────────────────────────────────────
  function reconnect() {
    connect(currentService);
  }

  // ── Clear log ───────────────────────────────────────────────
  function clearLog() {
    lines = [];
    lineCount = 0;
  }

  // ── Download log ────────────────────────────────────────────
  function downloadLog() {
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `honcho-${currentService}-${new Date().toISOString().slice(0, 19)}.log`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Filtered lines ──────────────────────────────────────────
  let filteredLines = $derived.by(() =>
    searchQuery
      ? lines.filter((l) => l.toLowerCase().includes(searchQuery.toLowerCase()))
      : lines
  );

  // ── Line coloring ───────────────────────────────────────────
  function lineClass(line: string): string {
    const lower = line.toLowerCase();
    if (lower.includes('error') || lower.includes('traceback') || lower.includes('exception')) {
      return 'text-red-400';
    }
    if (lower.includes('warn') || lower.includes('warning')) {
      return 'text-yellow-400';
    }
    if (lower.includes('info') || lower.includes('starting') || lower.includes('listening')) {
      return 'text-sky-400';
    }
    if (lower.includes('debug')) {
      return 'text-slate-500';
    }
    return 'text-slate-300';
  }

  // ── Detect scroll position for auto-scroll toggle ───────────
  function handleScroll() {
    if (!logContainer) return;
    const { scrollTop, scrollHeight, clientHeight } = logContainer;
    const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
    autoScroll = distanceFromBottom < 100;
  }
</script>

<div class="relative flex flex-col h-[calc(100dvh-3rem)] overflow-hidden">
  <!-- Header -->
  <div class="shrink-0 border-b border-border pb-3 mb-3">
    <div class="flex items-center justify-between mb-3">
      <div>
        <h1 class="text-2xl font-bold">Log Tail</h1>
        <p class="text-sm text-muted-foreground mt-1">Live container log streams</p>
      </div>
      <div class="flex items-center gap-2">
        <span class="flex items-center gap-1.5 text-xs">
          <span
            class="w-2 h-2 rounded-full"
            class:bg-emerald-500={connected}
            class:bg-red-500={!connected}
            class:animate-pulse={!connected}
          ></span>
          <span class="text-muted-foreground">{connected ? 'Connected' : 'Disconnected'}</span>
        </span>
      </div>
    </div>

    <!-- Service tabs -->
    <div class="flex items-center gap-1 bg-muted/30 rounded-lg p-1">
      {#each SERVICES as svc}
        <button
          onclick={() => switchService(svc.id)}
          class="px-3 py-1.5 text-sm rounded-md transition-colors duration-150 {currentService === svc.id ? 'bg-background shadow-sm font-medium text-foreground' : 'text-muted-foreground hover:bg-background/50'}"
        >
          <span class="mr-1">{svc.icon}</span>
          {svc.label}
        </button>
      {/each}
    </div>
  </div>

  <!-- Toolbar -->
  <div class="shrink-0 flex items-center gap-2 mb-2">
    <div class="flex-1 relative">
      <input
        type="text"
        bind:value={searchQuery}
        placeholder="Filter logs..."
        class="w-full bg-background border border-border rounded-md px-3 py-1.5 text-sm pl-8 focus:ring-2 focus:ring-ring focus:outline-none"
      />
      <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">🔍</span>
      {#if searchQuery}
        <button
          onclick={() => searchQuery = ''}
          class="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-xs"
        >✕</button>
      {/if}
    </div>

    <span class="text-xs text-muted-foreground shrink-0">
      {filteredLines.length} line{filteredLines.length !== 1 ? 's' : ''}
      {#if searchQuery}
        <span class="text-muted-foreground/60">({lines.length} total)</span>
      {/if}
    </span>

    <button
      onclick={() => {
        autoScroll = !autoScroll;
        if (autoScroll && logContainer) {
          logContainer.scrollTop = logContainer.scrollHeight;
        }
      }}
      class="px-2 py-1 text-xs border border-border rounded-md transition-colors"
      class:bg-primary={autoScroll}
      class:text-primary-foreground={autoScroll}
      class:bg-transparent={!autoScroll}
      class:text-muted-foreground={!autoScroll}
      title={autoScroll ? 'Auto-scroll: ON' : 'Auto-scroll: OFF'}
    >
      ↓ Auto
    </button>

    <button
      onclick={reconnect}
      class="px-2 py-1 text-xs border border-border rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      title="Reconnect"
    >
      ↻
    </button>
    <button
      onclick={clearLog}
      class="px-2 py-1 text-xs border border-border rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      title="Clear"
    >
      🗑
    </button>
    <button
      onclick={downloadLog}
      class="px-2 py-1 text-xs border border-border rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
      title="Download log"
    >
      ⬇
    </button>
  </div>

  <!-- Error banner -->
  {#if error}
    <div class="shrink-0 bg-destructive/10 text-destructive px-3 py-2 rounded-lg text-sm mb-2 flex items-center justify-between" role="alert">
      <span>{error}</span>
      <button onclick={reconnect} class="text-xs underline hover:no-underline">Retry</button>
    </div>
  {/if}

  <!-- Log viewer -->
  <div
    bind:this={logContainer}
    onscroll={handleScroll}
    class="flex-1 bg-[#0d1117] rounded-lg border border-border overflow-y-auto font-mono text-xs leading-relaxed min-h-0"
  >
    {#if filteredLines.length === 0}
      <div class="flex items-center justify-center h-full text-muted-foreground">
        {#if connected}
          <span>Waiting for log output...</span>
        {:else}
          <span>Connecting...</span>
        {/if}
      </div>
    {:else}
      <div class="p-2">
        {#each filteredLines as line, i}
          <div class="flex hover:bg-white/5 rounded px-1 {lineClass(line)}">
            <span class="shrink-0 w-12 text-right pr-3 text-slate-600 select-none">{i + 1}</span>
            <span class="break-all whitespace-pre-wrap">{line}</span>
          </div>
        {/each}
      </div>
    {/if}
  </div>

  <!-- Scroll-to-bottom button -->
  {#if !autoScroll}
    <button
      onclick={() => {
        if (logContainer) {
          logContainer.scrollTop = logContainer.scrollHeight;
          autoScroll = true;
        }
      }}
      class="absolute bottom-4 right-4 bg-primary text-primary-foreground px-3 py-1.5 rounded-full shadow-lg text-xs font-medium hover:bg-primary/90 transition-colors"
    >
      ↓ Scroll to bottom
    </button>
  {/if}
</div>
