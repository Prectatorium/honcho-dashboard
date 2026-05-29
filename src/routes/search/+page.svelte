<script lang="ts">
  import { get } from 'svelte/store';
  import { HonchoClient, HonchoError } from '$lib/api/honcho';
  import { workspaceId, error } from '$lib/stores';

  let query = $state('');
  let results = $state<any[]>([]);
  let loading = $state(false);

  async function search() {
    if (!query.trim()) return;
    loading = true;
    results = [];
    error.set(null);

    try {
      const c = new HonchoClient(get(workspaceId));
      const data = await c.search(query.trim(), 20);
      if (Array.isArray(data)) { results = data; }
      else if (data && typeof data === 'object') {
        results = (data as any).items ?? (data as any).results ?? [data];
      }
    } catch (e) {
      error.set(e instanceof HonchoError ? `API ${e.status}: ${e.body}` : 'Search failed');
    } finally {
      loading = false;
    }
  }

  function highlightText(text: string, term: string): string {
    if (!term) return text || '';
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return (text || '').replace(new RegExp(`(${escaped})`, 'gi'), '<mark class="bg-amber-200/30 text-foreground rounded px-0.5">$1</mark>');
  }
</script>

<div class="space-y-4">
  <div>
    <h1 class="text-2xl font-bold">Search</h1>
    <p class="text-sm text-muted-foreground mt-1">Semantic search across messages and observations</p>
  </div>

  <div class="flex gap-2">
    <div class="relative flex-1">
      <input
        bind:value={query}
        placeholder="Search query..."
        class="w-full bg-background border border-border rounded-md pl-3 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-shadow duration-150"
        onkeydown={(e) => e.key === 'Enter' && search()}
      />
      {#if query}
        <button
          onclick={() => query = ''}
          class="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          aria-label="Clear search"
        >✕</button>
      {/if}
    </div>
    <button
      onclick={search}
      disabled={loading || !query.trim()}
      class="px-4 py-2 text-sm bg-primary text-primary-foreground rounded-md hover:opacity-90 disabled:opacity-50 transition-opacity"
    >
      {loading ? 'Searching...' : 'Search'}
    </button>
  </div>

  {#if loading}
    <div class="space-y-2">
      {#each Array(3) as _}
        <div class="bg-card border border-border rounded-lg p-4 space-y-2">
          <div class="skeleton h-3 w-48 rounded-md"></div>
          <div class="skeleton h-4 w-full rounded-md"></div>
          <div class="skeleton h-4 w-3/4 rounded-md"></div>
        </div>
      {/each}
    </div>
  {:else if results.length > 0}
    <div class="space-y-2">
      {#each results as result, i}
        <div class="bg-card border border-border rounded-lg p-4 hover:shadow-md transition-shadow duration-150">
          <div class="flex items-center gap-2 text-xs text-muted-foreground mb-2">
            <span class="font-mono bg-muted px-1.5 py-0.5 rounded">{result.id || `#${i + 1}`}</span>
            {#if result.peer_id}
              <a href="/peers/{result.peer_id}" class="hover:text-primary transition-colors">Peer: {result.peer_id}</a>
            {/if}
            {#if result.session_id}
              <a href="/sessions/{result.session_id}" class="hover:text-primary transition-colors">Session: {result.session_id?.slice(0, 16)}…</a>
            {/if}
            {#if result.token_count}
              <span class="text-muted-foreground">{result.token_count} tokens</span>
            {/if}
          </div>
          <p class="text-sm whitespace-pre-wrap">{@html highlightText(result.content || result.text || JSON.stringify(result), query)}</p>
        </div>
      {/each}
    </div>
  {:else if !loading && query}
    {#if !$error}
      <div class="text-center py-16">
        <p class="text-4xl mb-3">🔍</p>
        <p class="text-muted-foreground">No results found</p>
      </div>
    {/if}
  {/if}
</div>
