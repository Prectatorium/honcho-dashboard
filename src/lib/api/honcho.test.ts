import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HonchoClient, HonchoError } from './honcho';

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

function mockResponse(status: number, body: object | string) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    text: () =>
      Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body)),
    json: () =>
      Promise.resolve(typeof body === 'string' ? JSON.parse(body) : body),
  });
}

describe('HonchoClient', () => {
  let client: HonchoClient;

  beforeEach(() => {
    mockFetch.mockReset();
    client = new HonchoClient('test-workspace');
  });

  // ── Constructor ────────────────────────────────────

  it('stores workspaceId', () => {
    const c = new HonchoClient('my-ws');
    expect(c.workspaceId).toBe('my-ws');
  });

  // ── Request helper behavior ────────────────────────

  it('builds correct API paths', async () => {
    mockFetch.mockResolvedValueOnce(mockResponse(200, {}));
    await client.listWorkspaces();
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v3/workspaces/list',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('sets Content-Type header', async () => {
    mockFetch.mockResolvedValueOnce(mockResponse(200, {}));
    await client.listWorkspaces();
    expect(mockFetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
      })
    );
  });

  it('throws HonchoError on non-ok responses', async () => {
    mockFetch.mockResolvedValueOnce(mockResponse(404, 'Not Found'));
    await expect(client.getPeer('nonexistent')).rejects.toThrow(HonchoError);
  });

  it('HonchoError has correct status and body', async () => {
    mockFetch.mockResolvedValueOnce(mockResponse(500, 'Server Error'));
    try {
      await client.getPeer('fail');
    } catch (e) {
      expect(e).toBeInstanceOf(HonchoError);
      expect((e as HonchoError).status).toBe(500);
      expect((e as HonchoError).body).toBe('Server Error');
    }
  });

  // ── Workspaces ─────────────────────────────────────

  it('listWorkspaces returns workspace list', async () => {
    const sample = { items: [{ id: 'ws1' }], total: 1, page: 1, size: 50, pages: 1 };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.listWorkspaces();
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('ws1');
  });

  it('getWorkspace fetches by ID', async () => {
    const sample = { id: 'ws1', created_at: '2026-01-01T00:00:00Z' };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.getWorkspace('ws1');
    expect(result.id).toBe('ws1');
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v3/workspaces/ws1',
      expect.any(Object)
    );
  });

  // ── Peers ──────────────────────────────────────────

  it('listPeers returns peer list', async () => {
    const sample = { items: [{ id: 'peer1', workspace_id: 'test-workspace' }], total: 1, page: 1, size: 50, pages: 1 };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.listPeers();
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('peer1');
  });

  it('getPeer returns single peer', async () => {
    const sample = { id: 'user-1', workspace_id: 'test-workspace', created_at: '2026-01-01T00:00:00Z' };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.getPeer('user-1');
    expect(result.id).toBe('user-1');
  });

  it('createPeer sends POST with body', async () => {
    mockFetch.mockResolvedValueOnce(mockResponse(200, { id: 'new-peer' }));
    await client.createPeer({ name: 'Test User' });
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v3/workspaces/test-workspace/peers',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('Test User'),
      })
    );
  });

  it('deletePeer sends DELETE', async () => {
    mockFetch.mockResolvedValueOnce(mockResponse(204, ''));
    await client.deletePeer('old-peer');
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v3/workspaces/test-workspace/peers/old-peer',
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  it('getPeerCard returns card', async () => {
    const sample = { peer_card: 'User likes Python' };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.getPeerCard('user-1');
    expect(result.peer_card).toBe('User likes Python');
  });

  it('setPeerCard sends PUT with card text', async () => {
    mockFetch.mockResolvedValueOnce(mockResponse(200, {}));
    await client.setPeerCard('user-1', 'Updated card');
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v3/workspaces/test-workspace/peers/user-1/card',
      expect.objectContaining({
        method: 'PUT',
        body: expect.stringContaining('Updated card'),
      })
    );
  });

  it('getPeerRepresentation returns representation', async () => {
    const sample = { representation: 'User is a developer.' };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.getPeerRepresentation('user-1');
    expect(result.representation).toBe('User is a developer.');
  });

  it('peerChat sends query with defaults', async () => {
    const sample = { content: 'User prefers Python.' };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.peerChat('user-1', 'What language?');
    expect(result.content).toBe('User prefers Python.');
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/peers/user-1/chat'),
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"query":"What language?"'),
      })
    );
  });

  // ── Sessions ───────────────────────────────────────

  it('listSessions returns session list', async () => {
    const sample = { items: [{ id: 'sess1', is_active: true }], total: 1, page: 1, size: 50, pages: 1 };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.listSessions();
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('sess1');
  });

  it('getSession returns single session', async () => {
    const sample = { id: 'sess1', is_active: true, workspace_id: 'test-workspace', created_at: '2026-01-01T00:00:00Z' };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.getSession('sess1');
    expect(result.id).toBe('sess1');
    expect(result.is_active).toBe(true);
  });

  it('getSessionMessages returns messages', async () => {
    const sample = { items: [{ id: 'msg1', content: 'Hello', peer_id: 'user-1', session_id: 'sess1' }], total: 1, page: 1, size: 50, pages: 1 };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.getSessionMessages('sess1', { limit: 10 });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].content).toBe('Hello');
  });

  it('addMessage sends POST with content', async () => {
    const sample = { id: 'msg-new', content: 'Hi', peer_id: 'bot-1', session_id: 'sess1' };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.addMessage('sess1', { peer_id: 'bot-1', content: 'Hi' });
    expect(result.content).toBe('Hi');
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v3/workspaces/test-workspace/sessions/sess1/messages',
      expect.objectContaining({ method: 'POST' })
    );
  });

  // ── Search ─────────────────────────────────────────

  it('search sends query', async () => {
    const sample = { items: [{ content: 'found it' }] };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.search('python', 5);
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/v3/workspaces/test-workspace/search',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"query":"python"'),
      })
    );
  });

  // ── Queue / Monitoring ─────────────────────────────

  it('getQueueStatus returns queue info', async () => {
    const sample = { total_work_units: 100, completed_work_units: 30, pending_work_units: 70, in_progress_work_units: 0, sessions: {} };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.getQueueStatus();
    expect(result.total_work_units).toBe(100);
    expect(result.pending_work_units).toBe(70);
  });

  it('scheduleDream triggers dream', async () => {
    const sample = { status: 'scheduled' };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.scheduleDream();
    expect(result.status).toBe('scheduled');
  });

  it('listConclusions returns conclusions', async () => {
    const sample = { items: [], total: 0, page: 1, size: 50, pages: 0 };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.listConclusions();
    expect(result.total).toBe(0);
  });

  // ── Health ─────────────────────────────────────────

  it('healthCheck returns status', async () => {
    const sample = { status: 'ok' };
    mockFetch.mockResolvedValueOnce(mockResponse(200, sample));
    const result = await client.healthCheck();
    expect(result.status).toBe('ok');
  });

  // ── Edge cases ─────────────────────────────────────

  it('handles network errors gracefully', async () => {
    mockFetch.mockRejectedValueOnce(new Error('Network failure'));
    await expect(client.healthCheck()).rejects.toThrow('Network failure');
  });

  it('handles empty JSON responses', async () => {
    mockFetch.mockResolvedValueOnce(mockResponse(200, {}));
    const result = await client.healthCheck();
    expect(result.status).toBeUndefined(); // empty response is valid
  });

  it('passes pagination params through', async () => {
    mockFetch.mockResolvedValueOnce(mockResponse(200, { items: [] }));
    await client.listPeers({ page: 2, size: 10 });
    const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(callBody.page).toBe(2);
    expect(callBody.size).toBe(10);
  });
});
