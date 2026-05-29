// ── Honcho Dashboard — Vanilla JS SPA ─────────────────────

const API_BASE = '/api/v3';

// ── State ─────────────────────────────────────────────────
const state = {
  workspaceId: null,
  workspaces: [],
  peers: [],
  sessions: [],
  currentRoute: 'overview',
  chatPeerId: null,
  chatMessages: [],
};

// ── API Client ────────────────────────────────────────────
async function api(path, opts = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...opts.headers },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API ${res.status}: ${body}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

async function apiPost(path, body = {}) {
  return api(path, { method: 'POST', body: JSON.stringify(body) });
}

// ── Navigation ────────────────────────────────────────────
const ROUTES = ['overview', 'peers', 'sessions', 'chat', 'monitoring', 'logs'];

function navigate(route) {
  if (!ROUTES.includes(route)) route = 'overview';
  state.currentRoute = route;

  // Update nav
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.route === route);
  });

  // Hide logs link handled separately
  if (route === 'logs') {
    window.open('/logs', '_blank');
    // Reset to previous
    setTimeout(() => {
      const prev = state._prevRoute || 'overview';
      document.querySelectorAll('.nav-item').forEach(el => {
        el.classList.toggle('active', el.dataset.route === prev);
      });
    }, 100);
    return;
  }
  state._prevRoute = route;

  renderPage(route);
}

// ── Render Dispatcher ─────────────────────────────────────
function renderPage(route) {
  const content = document.getElementById('content');
  content.innerHTML = '<div id="loading">Loading…</div>';

  switch (route) {
    case 'overview':    renderOverview(content); break;
    case 'peers':       renderPeers(content); break;
    case 'sessions':    renderSessions(content); break;
    case 'chat':        renderChat(content); break;
    case 'monitoring':  renderMonitoring(content); break;
    default:            content.innerHTML = '<div class="error-msg">Unknown page</div>';
  }
}

// ── Overview ──────────────────────────────────────────────
async function renderOverview(el) {
  try {
    const [ws, peers, sessions] = await Promise.all([
      apiPost(`/workspaces/${state.workspaceId}/peers/list`, { size: 1 }),
      apiPost(`/workspaces/${state.workspaceId}/sessions/list`, { size: 1 }),
      api(`/workspaces/${state.workspaceId}`),
    ]);

    const peerCount = peers?.total || 0;
    const sessionCount = sessions?.total || 0;

    el.innerHTML = `
      <div class="page-header"><h2>📊 Overview</h2></div>
      <div class="stats-grid">
        <div class="card"><h3>Workspace</h3><div class="value" style="font-size:16px">${ws?.id || '—'}</div></div>
        <div class="card"><h3>Peers</h3><div class="value">${peerCount}</div></div>
        <div class="card"><h3>Sessions</h3><div class="value">${sessionCount}</div></div>
        <div class="card"><h3>API Status</h3><div class="value" style="color:var(--green);font-size:18px">● Healthy</div></div>
      </div>
      <div class="card">
        <h3>Recent Sessions</h3>
        <div id="recent-sessions">Loading…</div>
      </div>
    `;

    // Load recent sessions
    const recentEl = document.getElementById('recent-sessions');
    try {
      const recent = await apiPost(`/workspaces/${state.workspaceId}/sessions/list`, { size: 5 });
      if (recent?.items?.length) {
        recentEl.innerHTML = `<table><thead><tr><th>ID</th><th>Peer</th><th>Status</th><th>Updated</th></tr></thead><tbody>`
          + recent.items.map(s => `<tr>
            <td><a href="#sessions/${s.id}">${s.id.slice(0, 12)}…</a></td>
            <td>${s.peer_id || '—'}</td>
            <td><span class="badge ${s.active ? 'green' : 'blue'}">${s.active ? 'Active' : 'Inactive'}</span></td>
            <td>${s.updated_at ? new Date(s.updated_at).toLocaleString() : '—'}</td>
          </tr>`).join('')
          + `</tbody></table>`;
      } else {
        recentEl.innerHTML = '<p style="color:var(--text-dim)">No sessions yet.</p>';
      }
    } catch (err) {
      recentEl.innerHTML = `<p class="error-msg">${err.message}</p>`;
    }
  } catch (err) {
    el.innerHTML = `<div class="error-msg">Failed to load overview: ${err.message}</div>`;
  }
}

// ── Peers ─────────────────────────────────────────────────
async function renderPeers(el, page = 1) {
  try {
    const data = await apiPost(`/workspaces/${state.workspaceId}/peers/list`, { page, size: 20 });
    const items = data?.items || [];
    state.peers = items;

    el.innerHTML = `
      <div class="page-header"><h2>👥 Peers</h2><span class="badge blue">${data?.total || 0} total</span></div>
      <div class="search-bar"><input type="text" id="peer-search" placeholder="Search peers…" oninput="filterPeers()"></div>
      <div class="card">
        <table id="peers-table">
          <thead><tr><th>ID</th><th>Name</th><th>Metadata</th><th>Actions</th></tr></thead>
          <tbody>${items.map(p => `
            <td class="peer-id">${p.id.slice(0, 16)}…</td>
            <td>${p.name || '—'}</td>
            <td>${p.metadata ? JSON.stringify(p.metadata).slice(0, 60) : '—'}</td>
            <td><button class="btn btn-sm" onclick="viewPeer('${p.id}')">View</button></td>
          `).join('')}</tbody>
        </table>
      </div>
    `;
  } catch (err) {
    el.innerHTML = `<div class="error-msg">Failed to load peers: ${err.message}</div>`;
  }
}

function filterPeers() {
  const q = document.getElementById('peer-search').value.toLowerCase();
  const rows = document.querySelectorAll('#peers-table tbody tr');
  rows.forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
}

async function viewPeer(peerId) {
  const content = document.getElementById('content');
  content.innerHTML = '<div id="loading">Loading peer…</div>';
  try {
    const [peer, card, repr] = await Promise.allSettled([
      api(`/workspaces/${state.workspaceId}/peers/${peerId}`),
      api(`/workspaces/${state.workspaceId}/peers/${peerId}/card`),
      apiPost(`/workspaces/${state.workspaceId}/peers/${peerId}/representation`, {}),
    ]);

    const p = peer.value || {};
    const c = card.value?.peer_card || 'No card saved.';
    const r = repr.value?.representation || 'No representation.';

    content.innerHTML = `
      <div class="page-header"><h2>👤 Peer Detail</h2><button class="btn" onclick="renderPeers(document.getElementById('content'))">← Back</button></div>
      <div class="card"><h3>ID</h3><p style="font-family:monospace;font-size:13px">${p.id}</p></div>
      <div class="card"><h3>Name</h3><p>${p.name || '—'}</p></div>
      <div class="card"><h3>Peer Card</h3><pre style="white-space:pre-wrap;font-size:13px">${c}</pre></div>
      <div class="card"><h3>Representation</h3><pre style="white-space:pre-wrap;font-size:13px;color:var(--text-dim)">${r}</pre></div>
    `;
  } catch (err) {
    content.innerHTML = `<div class="error-msg">${err.message}</div>`;
  }
}

// ── Sessions ──────────────────────────────────────────────
async function renderSessions(el) {
  try {
    const data = await apiPost(`/workspaces/${state.workspaceId}/sessions/list`, { size: 30 });
    const items = data?.items || [];

    el.innerHTML = `
      <div class="page-header"><h2>💬 Sessions</h2><span class="badge blue">${data?.total || 0} total</span></div>
      <div class="search-bar"><input type="text" id="session-search" placeholder="Search sessions…" oninput="filterSessions()"></div>
      <div class="card">
        <table id="sessions-table">
          <thead><tr><th>ID</th><th>Peer</th><th>Active</th><th>Messages</th><th>Updated</th></tr></thead>
          <tbody>${items.map(s => `
            <td>${s.id.slice(0, 16)}…</td>
            <td>${s.peer_id ? s.peer_id.slice(0, 16) + '…' : '—'}</td>
            <td><span class="badge ${s.active ? 'green' : 'red'}">${s.active ? 'Active' : 'Inactive'}</span></td>
            <td>${s.message_count ?? '—'}</td>
            <td>${s.updated_at ? new Date(s.updated_at).toLocaleString() : '—'}</td>
          `).join('')}</tbody>
        </table>
      </div>
    `;
  } catch (err) {
    el.innerHTML = `<div class="error-msg">Failed to load sessions: ${err.message}</div>`;
  }
}

function filterSessions() {
  const q = document.getElementById('session-search').value.toLowerCase();
  const rows = document.querySelectorAll('#sessions-table tbody tr');
  rows.forEach(row => {
    row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
  });
}

// ── Dialectic Chat ────────────────────────────────────────
async function renderChat(el) {
  // Pick first available peer
  let peers = state.peers;
  if (!peers.length) {
    try {
      const data = await apiPost(`/workspaces/${state.workspaceId}/peers/list`, { size: 5 });
      peers = data?.items || [];
      state.peers = peers;
    } catch {}
  }
  if (!state.chatPeerId && peers.length) state.chatPeerId = peers[0].id;

  el.innerHTML = `
    <div class="page-header"><h2>🗣️ Dialectic Chat</h2></div>
    <div class="card" style="margin-bottom:12px">
      <label style="font-size:13px;color:var(--text-dim)">Peer:&nbsp;</label>
      <select id="chat-peer-select" onchange="state.chatPeerId=this.value">
        ${peers.map(p => `<option value="${p.id}" ${p.id === state.chatPeerId ? 'selected' : ''}>${p.name || p.id.slice(0,16)}</option>`).join('') || '<option>No peers</option>'}
      </select>
      <label style="margin-left:16px;font-size:13px;color:var(--text-dim)">Reasoning:&nbsp;</label>
      <select id="chat-reasoning">
        <option value="minimal">Minimal</option>
        <option value="low" selected>Low</option>
        <option value="medium">Medium</option>
        <option value="high">High</option>
        <option value="max">Max</option>
      </select>
    </div>
    <div class="chat-container">
      <div class="chat-messages" id="chat-msgs">
        <p style="color:var(--text-dim);text-align:center">Send a message to begin…</p>
      </div>
      <div class="chat-input">
        <input type="text" id="chat-input" placeholder="Type your message…"
          onkeydown="if(event.key==='Enter')sendChat()">
        <button class="btn" onclick="sendChat()">Send</button>
      </div>
    </div>
  `;
}

async function sendChat() {
  const input = document.getElementById('chat-input');
  const msg = input.value.trim();
  if (!msg || !state.chatPeerId) return;
  input.value = '';

  const msgsEl = document.getElementById('chat-msgs');
  // Remove placeholder
  const placeholder = msgsEl.querySelector('p');
  if (placeholder) placeholder.remove();

  // Show user message
  const userMsg = document.createElement('div');
  userMsg.className = 'chat-msg user';
  userMsg.textContent = msg;
  msgsEl.appendChild(userMsg);
  msgsEl.scrollTop = msgsEl.scrollHeight;

  // Show loading
  const peerMsg = document.createElement('div');
  peerMsg.className = 'chat-msg peer';
  peerMsg.textContent = 'Thinking…';
  msgsEl.appendChild(peerMsg);
  msgsEl.scrollTop = msgsEl.scrollHeight;

  try {
    const reasoning = document.getElementById('chat-reasoning').value;
    const resp = await apiPost(
      `/workspaces/${state.workspaceId}/peers/${state.chatPeerId}/chat`,
      { query: msg, reasoning_level: reasoning, stream: false }
    );
    peerMsg.textContent = resp?.content || '(No response)';
  } catch (err) {
    peerMsg.textContent = `Error: ${err.message}`;
  }
  msgsEl.scrollTop = msgsEl.scrollHeight;
}

// ── Monitoring ────────────────────────────────────────────
async function renderMonitoring(el) {
  el.innerHTML = '<div id="loading">Loading monitoring data…</div>';
  try {
    const [health, queue] = await Promise.allSettled([
      (async () => { const r = await fetch('/api/health'); return r.json(); })(),
      apiPost(`/workspaces/${state.workspaceId}/queue/status`, {}),
    ]);

    const h = health.value || {};
    const q = queue.value || {};

    el.innerHTML = `
      <div class="page-header"><h2>📈 Monitoring</h2></div>
      <div class="stats-grid">
        <div class="card"><h3>API Health</h3><div class="value" style="color:var(--green);font-size:16px">${h.status || 'Unknown'}</div></div>
        <div class="card"><h3>Queue Length</h3><div class="value">${q.queue_length ?? '—'}</div></div>
        <div class="card"><h3>Active Workers</h3><div class="value">${q.active_workers ?? '—'}</div></div>
        <div class="card"><h3>Processed</h3><div class="value">${q.processed_total ?? '—'}</div></div>
      </div>
      <div class="card">
        <h3>Raw Queue Status</h3>
        <pre style="font-size:12px;overflow-x:auto">${JSON.stringify(q, null, 2)}</pre>
      </div>
    `;
  } catch (err) {
    el.innerHTML = `<div class="error-msg">Failed to load monitoring: ${err.message}</div>`;
  }
}

// ── Initialization ────────────────────────────────────────
async function init() {
  // Load workspaces
  try {
    const data = await apiPost('/workspaces/list', {});
    state.workspaces = data?.items || [];
    if (state.workspaces.length) {
      state.workspaceId = state.workspaces[0].id;
      const sel = document.getElementById('workspace-select');
      sel.innerHTML = state.workspaces.map(w =>
        `<option value="${w.id}">${w.id}</option>`
      ).join('');
      sel.onchange = () => { state.workspaceId = sel.value; renderPage(state.currentRoute); };
    }
  } catch (err) {
    document.getElementById('workspace-select').innerHTML = '<option>Error loading</option>';
  }

  // Nav handler
  document.querySelectorAll('.nav-item').forEach(el => {
    el.addEventListener('click', () => navigate(el.dataset.route));
  });

  // Hash router
  window.onhashchange = () => {
    const route = window.location.hash.slice(1);
    if (ROUTES.includes(route)) navigate(route);
  };

  // Initial render
  const initialRoute = window.location.hash.slice(1) || 'overview';
  navigate(initialRoute);
}

init();
