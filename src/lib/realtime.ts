import { writable } from 'svelte/store';

/**
 * A reactive store that automatically polls an async function at a fixed interval.
 *
 * Features:
 * - Immediate first fetch on `start()`
 * - Automatic polling at the specified interval
 * - Error tracking without losing stale data
 * - Manual `refresh()` for on-demand updates
 * - Clean `stop()` for component teardown
 * - Error backoff: doubles interval on consecutive errors, resets on success
 *
 * @example
 * ```svelte
 * <script>
 *   import { autoRefresh } from '$lib/realtime';
 *   import { onMount, onDestroy } from 'svelte';
 *   import { get } from 'svelte/store';
 *   import { workspaceId } from '$lib/stores';
 *   import { HonchoClient } from '$lib/api/honcho';
 *
 *   const queue = autoRefresh(
 *     () => new HonchoClient(get(workspaceId)).getQueueStatus(),
 *     15_000
 *   );
 *   onMount(() => queue.start());
 *   onDestroy(() => queue.stop());
 * </script>
 *
 * {#if $queue}
 *   <div>{$queue.pending_work_units} pending</div>
 * {/if}
 * {#if $queueError}
 *   <div class="error">{$queueError}</div>
 * {/if}
 * <button onclick={() => queue.refresh()}>Refresh now</button>
 * ```
 */
export interface AutoRefreshStore<T> {
  /** Subscribe to the latest fetched value (null before first fetch) */
  subscribe: (fn: (val: T | null) => void) => () => void;
  /** Subscribe to the latest error message (null when no error) */
  error: (fn: (val: string | null) => void) => () => void;
  /** Start polling. Fetches immediately, then at the interval. Idempotent. */
  start: () => void;
  /** Stop polling. Safe to call multiple times. */
  stop: () => void;
  /** Trigger a manual refresh (resets the interval timer and backoff) */
  refresh: () => Promise<void>;
}

export function autoRefresh<T>(
  fetcher: () => Promise<T>,
  intervalMs: number = 30_000
): AutoRefreshStore<T> {
  const data = writable<T | null>(null);
  const err = writable<string | null>(null);
  let timer: ReturnType<typeof setInterval> | null = null;
  let running = false;
  let consecutiveErrors = 0;
  let currentInterval = intervalMs;

  function getBackoffInterval(): number {
    if (consecutiveErrors === 0) return intervalMs;
    // Double on each error, cap at 5 minutes
    const backoff = intervalMs * Math.pow(2, consecutiveErrors - 1);
    return Math.min(backoff, 300_000);
  }

  async function tick(): Promise<void> {
    try {
      const result = await fetcher();
      data.set(result);
      err.set(null);
      // Reset backoff on success
      if (consecutiveErrors > 0) {
        consecutiveErrors = 0;
        currentInterval = intervalMs;
        // Restart timer with normal interval
        if (running && timer !== null) {
          clearInterval(timer);
          timer = setInterval(tick, currentInterval);
        }
      }
    } catch (e) {
      consecutiveErrors++;
      currentInterval = getBackoffInterval();
      const msg = e instanceof Error ? e.message : 'Refresh failed';
      err.set(msg);
      // Restart timer with backoff interval
      if (running && timer !== null) {
        clearInterval(timer);
        timer = setInterval(tick, currentInterval);
      }
      // Keep stale data visible — don't null it out
    }
  }

  function start(): void {
    if (running) return;
    running = true;
    consecutiveErrors = 0;
    currentInterval = intervalMs;
    tick(); // immediate first fetch
    timer = setInterval(tick, currentInterval);
  }

  function stop(): void {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    running = false;
  }

  function refresh(): Promise<void> {
    // Reset backoff on manual refresh
    consecutiveErrors = 0;
    currentInterval = intervalMs;
    if (running && timer !== null) {
      clearInterval(timer);
      timer = setInterval(tick, currentInterval);
    }
    return tick();
  }

  return {
    subscribe: data.subscribe,
    error: err.subscribe,
    start,
    stop,
    refresh,
  };
}
