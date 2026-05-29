<script lang="ts">
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import { page } from '$app/stores';
  import { HonchoClient, HonchoError } from '$lib/api/honcho';
  import { workspaceId, error as errorStore } from '$lib/stores';
  import type { Message } from '$lib/api/honcho';

  let messages = $state<Message[]>([]);
  let session = $state<any>(null);
  let loading = $state(true);
  let newContent = $state('');
  let newPeerId = $state('');

  const peerList = $derived([...new Set(messages.map((m) => m.peer_id))]);

  onMount(loadSession);

  async function loadSession() {
    loading = true;
    errorStore.set(null);
    const wid = get(workspaceId);
    const sessId = get(page).params.sessionId;
    try {
      const c = new HonchoClient(wid);
      try { session = await c.getSession(sessId); } catch { /* optional */ }
      const msgPage = await c.getSessionMessages(sessId, { limit: 200 });
      messages = msgPage.items;
    } catch (e) {
      errorStore.set(e instanceof HonchoError ? `API ${e.status}: ${e.body}` : 'Failed to load session');
    } finally {
      loading = false;
    }
  }

  async function sendMessage() {
    if (!newContent.trim() || !newPeerId.trim()) return;
    const wid = get(workspaceId);
    const sessId = get(page).params.sessionId;
    try {
      const c = new HonchoClient(wid);
      await c.addMessage(sessId, { peer_id: newPeerId, content: newContent });
      const msgPage = await c.getSessionMessages(sessId, { limit: 200 });
      messages = msgPage.items;
      newContent = '';
    } catch (e) {
      errorStore.set(e instanceof HonchoError ? `API ${e.status}: ${e.body}` : 'Failed to send');
    }
  }

  const sessionId = $state(get(page).params.sessionId);

  function formatTime(date: string) {
    return new Date(date).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
</script>

{#if loading}
  <div class="space-y-4">
    <div class="skeleton h-5 w-48 rounded-md mb-6"></div>
    {#each Array(4) as _}
      <div class="flex" class:justify-start={Math.random() > 0.5} class:justify-end={Math.random() <= 0.5}>
        <div class="skeleton h-12 w-3/5 rounded-lg"></div>
      </div>
    {/each}
  </div>
{:else}
  <div class="flex flex-col h-[calc(100vh-8rem)]">
    <!-- Header -->
    <div class="mb-4 shrink-0">
      <a href="/sessions" class="text-sm text-muted-foreground hover:text-foreground transition-colors">← Back to Sessions</a>
      <h1 class="text-xl font-bold mt-1 font-mono text-sm">{sessionId}</h1>
    </div>

    <!-- Messages container -->
    <div class="flex-1 overflow-y-auto space-y-3 pr-2 mb-4">
      {#each messages as msg (msg.id)}
        <div class="flex" class:justify-start={msg.peer_id !== newPeerId && msg.peer_id !== ''} class:justify-end={msg.peer_id === newPeerId}>
          <div class="max-w-[75%] rounded-lg px-4 py-2.5 shadow-sm"
            class:bg-muted={msg.peer_id !== 'user-default-hermes-agent'}
            class:bg-card={msg.peer_id === 'user-default-hermes-agent'}
            class:border={msg.peer_id === 'user-default-hermes-agent'}
            class:border-border={msg.peer_id === 'user-default-hermes-agent'}
          >
            <div class="flex items-center gap-2 mb-1">
              <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-secondary">{msg.peer_id}</span>
              <span class="text-[10px] text-muted-foreground">{formatTime(msg.created_at)}</span>
            </div>
            <p class="text-sm whitespace-pre-wrap break-words">{msg.content}</p>
            {#if msg.token_count}
              <p class="text-[10px] text-muted-foreground mt-1">{msg.token_count} tokens</p>
            {/if}
          </div>
        </div>
      {:else}
        <div class="text-center py-12 text-muted-foreground text-sm">No messages in this session</div>
      {/each}
    </div>

    <!-- Message input (sticky at bottom) -->
    <div class="bg-card border border-border rounded-lg p-3 shrink-0">
      <div class="flex gap-2">
        <input
          bind:value={newPeerId}
          placeholder="Peer ID"
          list="peer-ids"
          class="w-28 bg-background border border-border rounded-md px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <datalist id="peer-ids">
          {#each peerList as pid}
            <option value={pid} />
          {/each}
        </datalist>
        <input
          bind:value={newContent}
          placeholder="Type a message..."
          class="flex-1 bg-background border border-border rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          onkeydown={(e) => e.key === 'Enter' && sendMessage()}
        />
        <button
          onclick={sendMessage}
          disabled={!newContent.trim() || !newPeerId.trim()}
          class="px-3 py-1.5 text-sm bg-primary text-primary-foreground rounded-md hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0"
        >
          Send
        </button>
      </div>
    </div>
  </div>
{/if}
