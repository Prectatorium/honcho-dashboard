<script lang="ts">
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import { HonchoClient, HonchoError } from '$lib/api/honcho';
  import { workspaceId, peers, loadPeers, error } from '$lib/stores';

  let query = $state('');
  let peerId = $state('');
  let reasoningLevel = $state<'minimal' | 'low' | 'medium' | 'high' | 'max'>('medium');
  let response = $state('');
  let loading = $state(false);
  let copied = $state(false);

  onMount(() => loadPeers());

  const reasoningLevels = ['minimal', 'low', 'medium', 'high', 'max'] as const;

  async function submitQuery() {
    if (!query.trim()) return;
    loading = true;
    response = '';
    copied = false;
    error.set(null);

    try {
      const c = new HonchoClient(get(workspaceId));
      const url = peerId
        ? `/api/v3/workspaces/${get(workspaceId)}/peers/${peerId}/chat`
        : `/api/v3/workspaces/${get(workspaceId)}/peers/hermes/chat`;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: query.trim(),
          reasoning_level: reasoningLevel,
          stream: false,
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        throw new HonchoError(res.status, body);
      }

      const data = await res.json();
      response = data.content || JSON.stringify(data, null, 2);
    } catch (e) {
      error.set(e instanceof HonchoError ? `API ${e.status}: ${e.body}` : 'Dialectic query failed');
    } finally {
      loading = false;
    }
  }

  async function copyResponse() {
    try {
      await navigator.clipboard.writeText(response);
      copied = true;
      setTimeout(() => copied = false, 1500);
    } catch { /* no clipboard */ }
  }

  // Simple markdown-like formatting
  function formatResponse(text: string) {
    return text
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`(.+?)`/g, '<code class="bg-muted text-foreground px-1 rounded text-xs">$1</code>')
      .replace(/\n/g, '<br/>');
  }
</script>

<div class="flex flex-col h-[calc(100vh-6rem)]">
  <div class="mb-4 shrink-0">
    <h1 class="text-2xl font-bold">Dialectic Chat</h1>
    <p class="text-sm text-muted-foreground mt-1">Query Honcho's representation of a peer</p>
  </div>

  <!-- Controls -->
  <div class="bg-card border border-border rounded-lg p-3 mb-4 shrink-0 flex flex-wrap gap-3">
    <div class="flex items-center gap-2">
      <label class="text-xs text-muted-foreground font-medium">Peer</label>
      <select
        bind:value={peerId}
        class="bg-background border border-border rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
      >
        <option value="">Default (hermes)</option>
        {#each $peers as p}
          <option value={p.id}>{p.id}</option>
        {/each}
      </select>
    </div>
    <div class="flex items-center gap-2">
      <label class="text-xs text-muted-foreground font-medium">Reasoning</label>
      <div class="flex bg-muted rounded-md p-0.5">
        {#each reasoningLevels as level}
          <button
            onclick={() => reasoningLevel = level}
            class="px-2 py-1 text-xs rounded transition-colors duration-150"
            class:bg-primary={reasoningLevel === level}
            class:text-primary-foreground={reasoningLevel === level}
            class:text-muted-foreground={reasoningLevel !== level}
            class:hover:text-foreground={reasoningLevel !== level}
          >
            {level}
          </button>
        {/each}
      </div>
    </div>
  </div>

  <!-- Chat area -->
  <div class="flex-1 overflow-y-auto space-y-4 mb-4">
    {#if response}
      <div class="bg-card border border-border rounded-lg p-4 shadow-sm">
        <div class="flex items-center justify-between mb-2">
          <h2 class="text-sm font-semibold text-muted-foreground">Response</h2>
          <button
            onclick={copyResponse}
            class="flex items-center gap-1 px-2 py-1 rounded text-xs text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            title="Copy to clipboard"
            aria-label="Copy response to clipboard"
          >
            {#if copied}
              <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-success"><polyline points="20 6 9 17 4 12"/></svg>
              <span class="text-success">Copied</span>
            {:else}
              <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
              <span>Copy</span>
            {/if}
          </button>
        </div>
        <div class="text-sm whitespace-pre-wrap leading-relaxed">{@html formatResponse(response)}</div>
      </div>
    {/if}

    <!-- Help text when no response yet -->
    {#if !response && !loading}
      <div class="text-center py-12 px-4">
        <p class="text-4xl mb-3">🧠</p>
        <p class="text-muted-foreground text-sm mb-2">Ask Honcho about a peer's preferences, history, or patterns.</p>
        <p class="text-xs text-muted-foreground">Select a peer above, type a question, and press <kbd class="bg-muted px-1.5 py-0.5 rounded text-[10px]">Enter</kbd> or click <strong>Ask Honcho</strong>.</p>
      </div>
    {/if}
  </div>

  <!-- Input area (sticky bottom) -->
  <div class="bg-card border border-border rounded-lg p-3 shrink-0">
    <div class="flex gap-2">
      <input
        bind:value={query}
        placeholder="Ask Honcho about this user's preferences, history, patterns..."
        class="flex-1 bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        onkeydown={(e) => e.key === 'Enter' && !loading && submitQuery()}
      />
      <button
        onclick={submitQuery}
        disabled={loading || !query.trim()}
        class="px-4 py-2 text-sm bg-primary text-primary-foreground rounded-md hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0 flex items-center gap-1.5"
      >
        {#if loading}
          <span class="inline-flex gap-0.5">
            <span class="w-1 h-1 bg-current rounded-full animate-bounce" style="animation-delay: 0ms"></span>
            <span class="w-1 h-1 bg-current rounded-full animate-bounce" style="animation-delay: 150ms"></span>
            <span class="w-1 h-1 bg-current rounded-full animate-bounce" style="animation-delay: 300ms"></span>
          </span>
          Thinking
        {:else}
          Ask Honcho
        {/if}
      </button>
    </div>
  </div>
</div>
