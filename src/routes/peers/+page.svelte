<script lang="ts">
  import { get } from 'svelte/store';
  import { workspaceId, peers, loading, error, loadPeers } from '$lib/stores';
  import { HonchoClient, HonchoError } from '$lib/api/honcho';

  let search = $state('');
  let deleteConfirm = $state<string | null>(null);
  let copiedId = $state<string | null>(null);

  const filtered = $derived(
    $peers.filter((p) =>
      p.id.toLowerCase().includes(search.toLowerCase()) ||
      (p.name?.toLowerCase().includes(search.toLowerCase()) ?? false)
    )
  );

  $effect(() => { loadPeers(get(workspaceId)); });

  async function deletePeer(peerId: string) {
    try {
      const c = new HonchoClient(get(workspaceId));
      await c.deletePeer(peerId);
      await loadPeers(get(workspaceId));
    } catch (e) {
      error.set(e instanceof HonchoError ? `API ${e.status}: ${e.body}` : 'Delete failed');
    }
    deleteConfirm = null;
  }

  function timeAgo(date: string) {
    const diff = Date.now() - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  }

  async function copyPeerId(id: string) {
    try {
      // Try modern clipboard API first
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(id);
      } else {
        // Fallback: use textarea + execCommand
        const ta = document.createElement('textarea');
        ta.value = id;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      copiedId = id;
      setTimeout(() => copiedId = null, 1500);
    } catch {
      // Final fallback: show the ID in a prompt
      prompt('Copy this peer ID:', id);
    }
  }
</script>

<div class="space-y-4">
  <div class="flex items-center justify-between">
    <h1 class="text-2xl font-bold">Peers</h1>
    <div class="relative">
      <input
        bind:value={search}
        placeholder="Search peers..."
        class="bg-background border border-border rounded-md pl-3 pr-8 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-shadow duration-150 w-60"
      />
      {#if search}
        <button
          onclick={() => search = ''}
          class="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-sm"
          aria-label="Clear search"
        >✕</button>
      {/if}
    </div>
  </div>

  {#if $loading}
    <!-- Skeleton loading -->
    <div class="bg-card border border-border rounded-lg overflow-hidden">
      <div class="p-4 space-y-3">
        {#each Array(5) as _}
          <div class="flex items-center gap-4">
            <div class="skeleton h-4 w-48 rounded-md"></div>
            <div class="skeleton h-4 w-16 rounded-md"></div>
            <div class="skeleton h-4 w-12 rounded-md ml-auto"></div>
          </div>
        {/each}
      </div>
    </div>
  {:else if filtered.length === 0}
    <div class="text-center py-16">
      <p class="text-4xl mb-3">👥</p>
      <p class="text-muted-foreground">{search ? 'No peers match your search' : 'No peers yet'}</p>
    </div>
  {:else}
    <div class="bg-card border border-border rounded-lg overflow-hidden shadow-sm">
      <table class="w-full text-sm">
        <thead class="bg-muted text-muted-foreground text-xs uppercase tracking-wider">
          <tr>
            <th class="text-left px-4 py-3 font-semibold">ID</th>
            <th class="text-left px-4 py-3 font-semibold">Created</th>
            <th class="text-left px-4 py-3 font-semibold">Metadata</th>
            <th class="text-right px-4 py-3 font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          {#each filtered as peer (peer.id)}
            <tr class="hover:bg-muted/50 transition-colors duration-150">
              <td class="px-4 py-3">
                <div class="flex items-center gap-2">
                  <a href="/peers/{peer.id}" class="font-mono text-xs hover:text-primary transition-colors truncate max-w-[250px] block">
                    {peer.id}
                  </a>
                  <button
                    onclick={() => copyPeerId(peer.id)}
                    class="shrink-0 p-0.5 rounded text-muted-foreground hover:text-foreground transition-colors"
                    title="Copy peer ID"
                    aria-label="Copy peer ID"
                  >
                    {#if copiedId === peer.id}
                      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-success"><polyline points="20 6 9 17 4 12"/></svg>
                    {:else}
                      <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                    {/if}
                  </button>
                </div>
              </td>
              <td class="px-4 py-3 text-muted-foreground text-xs" title={new Date(peer.created_at).toLocaleString()}>
                {timeAgo(peer.created_at)}
              </td>
              <td class="px-4 py-3">
                {#if peer.metadata && Object.keys(peer.metadata).length > 0}
                  <span class="text-xs bg-secondary text-secondary-foreground px-2 py-0.5 rounded-full font-medium">
                    {Object.keys(peer.metadata).length} field{Object.keys(peer.metadata).length !== 1 ? 's' : ''}
                  </span>
                {:else}
                  <span class="text-muted-foreground text-xs">—</span>
                {/if}
              </td>
              <td class="px-4 py-3 text-right">
                <button
                  onclick={() => deleteConfirm = peer.id}
                  class="text-destructive/60 hover:text-destructive text-xs transition-colors"
                >
                  Delete
                </button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<!-- Delete confirmation dialog with backdrop blur -->
{#if deleteConfirm}
  <div
    class="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50"
    onclick={() => deleteConfirm = null}
  >
    <div
      class="bg-card border border-border rounded-lg shadow-xl p-6 max-w-sm mx-4 w-full"
      onclick={(e) => e.stopPropagation()}
    >
      <h3 class="font-semibold text-lg mb-2">Delete Peer</h3>
      <p class="text-sm text-muted-foreground mb-4">
        Are you sure you want to delete peer
        <code class="text-xs bg-muted text-foreground px-1.5 py-0.5 rounded">{deleteConfirm}</code>?
        This action cannot be undone.
      </p>
      <div class="flex justify-end gap-2">
        <button
          onclick={() => deleteConfirm = null}
          class="px-3 py-1.5 text-sm border border-border rounded-md hover:bg-muted transition-colors"
        >
          Cancel
        </button>
        <button
          onclick={() => deletePeer(deleteConfirm)}
          class="px-3 py-1.5 text-sm bg-destructive text-destructive-foreground rounded-md hover:opacity-90 transition-opacity"
        >
          Delete
        </button>
      </div>
    </div>
  </div>
{/if}
