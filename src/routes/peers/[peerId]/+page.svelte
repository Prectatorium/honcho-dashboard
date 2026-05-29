<script lang="ts">
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import { page } from '$app/stores';
  import { HonchoClient, HonchoError } from '$lib/api/honcho';
  import { workspaceId, error as errorStore, peers } from '$lib/stores';
  import type { Peer } from '$lib/api/honcho';

  let peer = $state<Peer | null>(null);
  let card = $state<string | null>(null);
  let representation = $state<string>('');
  let loading = $state(true);
  let activeTab = $state<'info' | 'card' | 'representation'>('info');

  const peerId = $derived(get(page).params.peerId);

  onMount(loadPeer);

  async function loadPeer() {
    loading = true;
    errorStore.set(null);
    const wid = get(workspaceId);
    const pid = get(page).params.peerId;

    // Try to find peer in the already-loaded list first
    const peerList = get(peers);
    const found = peerList.find((p) => p.id === pid);
    if (found) {
      peer = found;
    }

    // Also try API for card/representation (these may fail gracefully)
    try {
      const c = new HonchoClient(wid);
      const cardRes = await c.getPeerCard(pid);
      card = cardRes.peer_card;
    } catch { /* card is optional */ }

    try {
      const c = new HonchoClient(wid);
      const repRes = await c.getPeerRepresentation(pid);
      representation = repRes.representation;
    } catch { /* representation is optional */ }

    loading = false;
  }

  async function saveCard() {
    if (!peer) return;
    const wid = get(workspaceId);
    const pid = get(page).params.peerId;
    try {
      const c = new HonchoClient(wid);
      await c.setPeerCard(pid, card || '');
    } catch (e) {
      errorStore.set(e instanceof HonchoError ? `API ${e.status}: ${e.body}` : 'Failed to save card');
    }
  }
</script>

{#if loading}
  <div class="text-center py-12 text-muted-foreground">Loading...</div>
{:else if peer}
  <div class="space-y-4">
    <div>
      <a href="/peers" class="text-sm text-muted-foreground hover:text-foreground transition-colors">← Back to Peers</a>
      <h1 class="text-2xl font-bold mt-2 font-mono text-sm">{peer.id}</h1>
    </div>

    <!-- Tabs -->
    <div class="flex gap-1 border-b border-border">
      {#each [['info', 'Info'], ['card', 'Peer Card'], ['representation', 'Representation']] as [tab, label]}
        <button
          onclick={() => activeTab = tab as typeof activeTab}
          class="px-4 py-2 text-sm border-b-2 -mb-px transition-colors duration-150"
          class:border-primary={activeTab === tab}
          class:border-transparent={activeTab !== tab}
          class:text-foreground={activeTab === tab}
          class:text-muted-foreground={activeTab !== tab}
        >
          {label}
        </button>
      {/each}
    </div>

    {#if activeTab === 'info'}
      <div class="bg-card border border-border rounded-lg p-4 space-y-3">
        <div class="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span class="text-muted-foreground">ID</span>
            <div class="font-mono text-xs mt-1">{peer.id}</div>
          </div>
          <div>
            <span class="text-muted-foreground">Workspace</span>
            <div class="font-mono text-xs mt-1">{peer.workspace_id}</div>
          </div>
          <div>
            <span class="text-muted-foreground">Created</span>
            <div class="text-xs mt-1">{new Date(peer.created_at).toLocaleString()}</div>
          </div>
        </div>

        {#if peer.metadata && Object.keys(peer.metadata).length > 0}
          <div>
            <span class="text-muted-foreground text-sm">Metadata</span>
            <pre class="mt-2 bg-muted rounded-md p-3 text-xs overflow-x-auto">{JSON.stringify(peer.metadata, null, 2)}</pre>
          </div>
        {/if}

        {#if peer.configuration && Object.keys(peer.configuration).length > 0}
          <div>
            <span class="text-muted-foreground text-sm">Configuration</span>
            <pre class="mt-2 bg-muted rounded-md p-3 text-xs overflow-x-auto">{JSON.stringify(peer.configuration, null, 2)}</pre>
          </div>
        {/if}
      </div>

    {:else if activeTab === 'card'}
      <div class="space-y-3">
        <textarea
          bind:value={card}
          placeholder="Peer card content..."
          rows="12"
          class="w-full bg-background border border-border rounded-md px-3 py-2 text-sm font-mono focus:ring-2 focus:ring-ring focus:outline-none"
        ></textarea>
        <button onclick={saveCard} class="px-4 py-2 text-sm bg-primary text-primary-foreground rounded-md hover:opacity-90 transition-opacity">
          Save Card
        </button>
      </div>

    {:else if activeTab === 'representation'}
      {#if representation}
        <div class="bg-card border border-border rounded-lg p-4">
          <pre class="text-sm whitespace-pre-wrap">{representation}</pre>
        </div>
      {:else}
        <div class="text-center py-8 text-muted-foreground text-sm">
          No representation available. The deriver may not have processed this peer yet.
        </div>
      {/if}
    {/if}
  </div>
{:else}
  <div class="text-center py-12">
    <p class="text-4xl mb-3">🔍</p>
    <p class="text-muted-foreground mb-4">Peer not found</p>
    <a href="/peers" class="text-sm text-primary hover:underline">← Back to Peers</a>
  </div>
{/if}
