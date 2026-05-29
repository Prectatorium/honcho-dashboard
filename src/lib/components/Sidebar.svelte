<script lang="ts">
  import { page } from '$app/stores';
  import { workspaceId, workspaces, error, theme, toggleTheme, reducedMotion, toggleMotion } from '$lib/stores';

  let open = $state(true);

  const nav = [
    { href: '/', label: 'Overview', icon: '📊' },
    { href: '/peers', label: 'Peers', icon: '👥' },
    { href: '/sessions', label: 'Sessions', icon: '💬' },
    { href: '/chat', label: 'Dialectic Chat', icon: '🧠' },
    { href: '/search', label: 'Search', icon: '🔍' },
    { href: '/monitoring', label: 'Monitoring', icon: '📈' },
    { href: '/logs', label: 'Log Tail', icon: '📜' },
  ];

  // Use $page directly in template for reactivity — this function is only for initial SSR
  function isActive(href: string, pathname: string) {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  }
</script>

{#if open}
  <aside class="w-64 shrink-0 bg-card border-r border-border flex flex-col h-full">
    <!-- Header -->
    <div class="p-4 border-b border-border">
      <div class="flex items-center justify-between">
        <h1 class="text-lg font-bold tracking-tight flex items-center gap-2">
          <span class="text-xl">🧠</span>
          <span>Honcho</span>
        </h1>
        <button
          onclick={() => open = false}
          class="text-muted-foreground hover:text-foreground text-sm rounded-md p-1 hover:bg-secondary transition-colors duration-150"
          title="Collapse sidebar"
        >✕</button>
      </div>
      {#if $workspaces.length > 0}
        <select
          bind:value={$workspaceId}
          class="mt-3 w-full bg-background border border-border rounded-md px-2 py-1.5 text-sm focus:ring-2 focus:ring-ring focus:outline-none transition-shadow duration-150"
        >
          {#each $workspaces as ws}
            <option value={ws.id}>{ws.id}</option>
          {/each}
        </select>
      {/if}
    </div>

    <!-- Navigation — $page.url.pathname is reactive -->
    <nav class="flex-1 p-2 space-y-1 overflow-y-auto">
      {#each nav as item}
        {@const active = isActive(item.href, $page.url.pathname)}
        <a
          href={item.href}
          class="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-all duration-150"
          class:bg-secondary={active}
          class:font-semibold={active}
          class:text-foreground={active}
          class:text-muted-foreground={!active}
          class:border-l-2={active}
          class:border-l-accent={active}
          class:pl-[10px]={active}
          class:hover:bg-secondary={!active}
          class:hover:translate-x-0.5={!active}
        >
          <span class="text-base">{item.icon}</span>
          {item.label}
        </a>
      {/each}
    </nav>

    <!-- Footer toggles -->
    <div class="p-3 border-t border-border flex items-center justify-between gap-2">
      <div class="flex items-center gap-1">
        <!-- Theme toggle -->
        <button
          onclick={toggleTheme}
          class="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors duration-150"
          title={$theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={$theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {#if $theme === 'dark'}
            <!-- Sun icon = switch to light -->
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
          {:else}
            <!-- Moon icon = switch to dark -->
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
          {/if}
        </button>

        <!-- Motion toggle -->
        <button
          onclick={toggleMotion}
          class="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors duration-150"
          title={$reducedMotion ? 'Enable animations' : 'Reduce motion (disable animations)'}
          aria-label={$reducedMotion ? 'Enable animations' : 'Reduce motion'}
        >
          {#if $reducedMotion}
            <!-- Play icon = enable motion -->
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
          {:else}
            <!-- Activity icon = animations on -->
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
          {/if}
        </button>
      </div>

      <span class="text-xs text-muted-foreground">{$workspaces.length} workspace{$workspaces.length !== 1 ? 's' : ''}</span>
    </div>
  </aside>
{:else}
  <button
    onclick={() => open = true}
    class="absolute top-3 left-3 z-50 bg-card border border-border rounded-md px-2 py-1 text-sm hover:bg-secondary transition-colors duration-150"
    title="Open sidebar"
    aria-label="Open sidebar"
  >
    ☰
  </button>
{/if}
