import type { paths, components } from './types';

export type Workspace = components['schemas']['Workspace'];
export type Peer = components['schemas']['Peer'];
export type Session = components['schemas']['Session'];
export type Message = components['schemas']['Message'];
export type QueueStatus = components['schemas']['QueueStatus'];
export type PageWorkspace = components['schemas']['Page_Workspace_'];
export type PagePeer = components['schemas']['Page_Peer_'];
export type PageSession = components['schemas']['Page_Session_'];
export type PageMessage = components['schemas']['Page_Message_'];

const API_BASE = '/api/v3';

export class HonchoError extends Error {
  constructor(
    public status: number,
    public body: string
  ) {
    super(`Honcho API error ${status}: ${body}`);
    this.name = 'HonchoError';
  }
}

export class HonchoClient {
  constructor(public readonly workspaceId: string) {}

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new HonchoError(res.status, body);
    }
    // Handle 204 No Content (DELETE, etc.)
    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  }

  // ── Workspaces ──────────────────────────────────────────────

  async listWorkspaces(): Promise<PageWorkspace> {
    return this.request<PageWorkspace>('/workspaces/list', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  async getWorkspace(id: string): Promise<Workspace> {
    return this.request<Workspace>(`/workspaces/${id}`);
  }

  async createWorkspace(data: { id: string; metadata?: Record<string, unknown> }): Promise<Workspace> {
    return this.request<Workspace>('/workspaces', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateWorkspace(id: string, data: Record<string, unknown>): Promise<Workspace> {
    return this.request<Workspace>(`/workspaces/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteWorkspace(id: string): Promise<void> {
    await this.request(`/workspaces/${id}`, { method: 'DELETE' });
  }

  // ── Peers ───────────────────────────────────────────────────

  async listPeers(params?: { page?: number; size?: number }): Promise<PagePeer> {
    return this.request<PagePeer>(`/workspaces/${this.workspaceId}/peers/list`, {
      method: 'POST',
      body: JSON.stringify(params ?? {}),
    });
  }

  async getPeer(peerId: string): Promise<Peer> {
    return this.request<Peer>(`/workspaces/${this.workspaceId}/peers/${peerId}`);
  }

  async createPeer(data: { id?: string; name?: string; metadata?: Record<string, unknown> }): Promise<Peer> {
    return this.request<Peer>(`/workspaces/${this.workspaceId}/peers`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updatePeer(peerId: string, data: Record<string, unknown>): Promise<Peer> {
    return this.request<Peer>(`/workspaces/${this.workspaceId}/peers/${peerId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deletePeer(peerId: string): Promise<void> {
    await this.request(`/workspaces/${this.workspaceId}/peers/${peerId}`, { method: 'DELETE' });
  }

  async getPeerCard(peerId: string): Promise<{ peer_card: string | null }> {
    return this.request(`/workspaces/${this.workspaceId}/peers/${peerId}/card`);
  }

  async setPeerCard(peerId: string, card: string): Promise<void> {
    await this.request(`/workspaces/${this.workspaceId}/peers/${peerId}/card`, {
      method: 'PUT',
      body: JSON.stringify({ card }),
    });
  }

  async getPeerRepresentation(peerId: string): Promise<{ representation: string }> {
    return this.request(`/workspaces/${this.workspaceId}/peers/${peerId}/representation`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  async peerChat(
    peerId: string,
    query: string,
    options?: { session_id?: string; reasoning_level?: 'minimal' | 'low' | 'medium' | 'high' | 'max'; stream?: boolean }
  ): Promise<{ content: string }> {
    return this.request(`/workspaces/${this.workspaceId}/peers/${peerId}/chat`, {
      method: 'POST',
      body: JSON.stringify({ query, reasoning_level: 'low', stream: false, ...options }),
    });
  }

  // ── Sessions ────────────────────────────────────────────────

  async listSessions(params?: { page?: number; size?: number }): Promise<PageSession> {
    return this.request<PageSession>(`/workspaces/${this.workspaceId}/sessions/list`, {
      method: 'POST',
      body: JSON.stringify(params ?? {}),
    });
  }

  async getSession(sessionId: string): Promise<Session> {
    return this.request<Session>(`/workspaces/${this.workspaceId}/sessions/${sessionId}`);
  }

  async createSession(data: { id?: string; peer_id?: string; metadata?: Record<string, unknown> }): Promise<Session> {
    return this.request<Session>(`/workspaces/${this.workspaceId}/sessions`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateSession(sessionId: string, data: Record<string, unknown>): Promise<Session> {
    return this.request<Session>(`/workspaces/${this.workspaceId}/sessions/${sessionId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.request(`/workspaces/${this.workspaceId}/sessions/${sessionId}`, { method: 'DELETE' });
  }

  async getSessionMessages(
    sessionId: string,
    params?: { limit?: number; offset?: number }
  ): Promise<PageMessage> {
    return this.request<PageMessage>(`/workspaces/${this.workspaceId}/sessions/${sessionId}/messages/list`, {
      method: 'POST',
      body: JSON.stringify(params ?? {}),
    });
  }

  async addMessage(sessionId: string, data: { peer_id: string; content: string; metadata?: Record<string, unknown> }): Promise<Message> {
    return this.request<Message>(`/workspaces/${this.workspaceId}/sessions/${sessionId}/messages`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getSessionContext(sessionId: string): Promise<{ context: string }> {
    return this.request(`/workspaces/${this.workspaceId}/sessions/${sessionId}/context`);
  }

  async getSessionSummaries(sessionId: string): Promise<components['schemas']['SessionSummaries']> {
    return this.request(`/workspaces/${this.workspaceId}/sessions/${sessionId}/summaries`);
  }

  // ── Search ──────────────────────────────────────────────────

  async search(query: string, limit = 10): Promise<unknown> {
    return this.request(`/workspaces/${this.workspaceId}/search`, {
      method: 'POST',
      body: JSON.stringify({ query, limit }),
    });
  }

  // ── Queue / Monitoring ──────────────────────────────────────

  async getQueueStatus(): Promise<QueueStatus> {
    return this.request<QueueStatus>(`/workspaces/${this.workspaceId}/queue/status`);
  }

  async scheduleDream(): Promise<{ status: string }> {
    return this.request(`/workspaces/${this.workspaceId}/schedule_dream`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  // ── Conclusions ─────────────────────────────────────────────

  async listConclusions(params?: { page?: number; size?: number }): Promise<components['schemas']['Page_Conclusion_']> {
    return this.request(`/workspaces/${this.workspaceId}/conclusions/list`, {
      method: 'POST',
      body: JSON.stringify(params ?? {}),
    });
  }

  // ── Health ──────────────────────────────────────────────────

  async healthCheck(): Promise<{ status: string }> {
    // Health check is at /api/health (not under /api/v3)
    const res = await fetch('/api/health', {
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new HonchoError(res.status, body);
    }
    return res.json() as Promise<{ status: string }>;
  }
}
