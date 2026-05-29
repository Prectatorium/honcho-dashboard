<script lang="ts">
  import { onMount } from 'svelte';
  import { loadWorkspaces, error, theme, reducedMotion } from '$lib/stores';
  import Sidebar from '$lib/components/Sidebar.svelte';
  import '../app.css';

  let themeColor = $derived($theme === 'dark' ? '#0F172A' : '#FAFAF9');

  onMount(() => {
    loadWorkspaces().catch(() => {});

    theme.subscribe((t) => {
      document.documentElement.classList.toggle('dark', t === 'dark');
    });
    reducedMotion.subscribe((m) => {
      document.documentElement.classList.toggle('no-transitions', m);
    });
  });
</script>

<svelte:head>
  <meta name="theme-color" content={themeColor} />
</svelte:head>

<div class="flex h-screen overflow-hidden">
  <Sidebar />

  <main class="flex-1 overflow-y-auto bg-background">
    {#if $error}
      <div class="bg-destructive/10 text-destructive px-4 py-3 border-b text-sm flex items-center justify-between">
        <span>⚠ {$error}</span>
        <button onclick={() => error.set(null)} class="opacity-60 hover:opacity-100">✕</button>
      </div>
    {/if}

    <div class="p-6 max-w-6xl mx-auto">
      <slot />
    </div>
  </main>
</div>
