<script lang="ts">
  import { get } from 'svelte/store';
  import { workspaceId, sessions, loading, loadSessions } from '$lib/stores';

  let search = $state('');
  let sortAsc = $state(false);

  const filtered = $derived(
    $sessions
      .filter((s) => s.id.toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => {
        const diff = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        return sortAsc ? -diff : diff;
      })
  );

  $effect(() => { loadSessions(get(workspaceId)); });

  function timeAgo(date: string) {
    const diff = Date.now() - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  }
</script>

<div class="space-y-4">
  <div class="flex items-center justify-between">
    <h1 class="text-2xl font-bold">Sessions</h1>
    <div class="relative">
      <input
        bind:value={search}
        placeholder="Search sessions..."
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
    <div class="bg-card border border-border rounded-lg overflow-hidden">
      <div class="p-4 space-y-3">
        {#each Array(5) as _}
          <div class="flex items-center gap-4">
            <div class="skeleton h-4 w-64 rounded-md"></div>
            <div class="skeleton h-4 w-14 rounded-md"></div>
            <div class="skeleton h-4 w-16 rounded-md ml-auto"></div>
          </div>
        {/each}
      </div>
    </div>
  {:else if filtered.length === 0}
    <div class="text-center py-16">
      <p class="text-4xl mb-3">💬</p>
      <p class="text-muted-foreground">{search ? 'No sessions match your search' : 'No sessions yet'}</p>
    </div>
  {:else}
    <div class="bg-card border border-border rounded-lg overflow-hidden shadow-sm">
      <table class="w-full text-sm">
        <thead class="bg-muted text-muted-foreground text-xs uppercase tracking-wider">
          <tr>
            <th class="text-left px-4 py-3 font-semibold">Session ID</th>
            <th class="text-left px-4 py-3 font-semibold">Status</th>
            <th class="text-left px-4 py-3 font-semibold cursor-pointer hover:text-foreground select-none" onclick={() => sortAsc = !sortAsc}>
              Created {sortAsc ? '↑' : '↓'}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-border">
          {#each filtered as session (session.id)}
            <tr class="hover:bg-muted/50 transition-colors duration-150">
              <td class="px-4 py-3">
                <a href="/sessions/{session.id}" class="font-mono text-xs hover:text-primary transition-colors truncate max-w-[300px] block">
                  {session.id}
                </a>
              </td>
              <td class="px-4 py-3">
                <span class="inline-flex items-center gap-1.5 text-xs px-2 py-0.5 rounded-full font-medium bg-success/10" class:text-success={session.is_active} class:bg-muted={!session.is_active} class:text-muted-foreground={!session.is_active}>
                  <span class="w-1.5 h-1.5 rounded-full inline-block"
                    class:bg-success={session.is_active}
                    class:bg-muted-foreground={!session.is_active}
                  />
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
    </div>
  {/if}
</div>
