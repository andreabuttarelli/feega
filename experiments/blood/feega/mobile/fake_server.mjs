import { createServer } from 'node:http';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

const PORT = Number(process.env.FEEGA_FAKE_PORT ?? 4791);
const HOST = '127.0.0.1';
const BASE = `http://${HOST}:${PORT}`;
const USER = { id: 'u1', email: 'test@example.com', password: '123456', name: 'Test User' };
const ORG = { id: 'o1', name: 'Demo Org', role: 'Owner' };
const projects = [
  { id: 'p1', name: 'shop', framework: 'SvelteKit', lastOpenedAt: new Date().toISOString(), lastEditedAt: null, lastEditedBy: null, presence: [{ userId: 'u1', name: 'Test User' }], sandbox: 's1' },
  { id: 'p2', name: 'feega-site', framework: 'SvelteKit', lastOpenedAt: new Date().toISOString(), lastEditedAt: null, lastEditedBy: null, presence: [], sandbox: 's2' },
  { id: 'p3', name: 'landing', framework: null, lastOpenedAt: new Date().toISOString(), lastEditedAt: null, lastEditedBy: null, presence: [], sandbox: null },
  { id: 'p4', name: 'docs', framework: null, lastOpenedAt: new Date().toISOString(), lastEditedAt: null, lastEditedBy: null, presence: [], sandbox: null }
];
const hosts = [
  { id: 'cloud-shop', name: 'shop', kind: 'cloud', online: true, projectId: 'p1', platform: null, lastSeenAt: new Date().toISOString() },
  { id: 'mac-1', name: 'MacBook Pro', kind: 'own', online: true, projectId: null, platform: 'darwin', lastSeenAt: new Date().toISOString() },
  { id: 'studio-1', name: 'Studio', kind: 'own', online: false, projectId: null, platform: 'darwin', lastSeenAt: null }
];
let chats = [
  { id: 'c1', agent: 'claude', slug: null, title: 'Tidy the pricing grid', last: 'The grid is in src/styles/pricing.css.', updatedAt: Date.now() - 60000, running: false, cwd: '/work/shop', waiting: false, queued: 0 },
  { id: 'c2', agent: 'codex', slug: null, title: 'Rewrite the hero', last: 'Editing Hero.tsx', updatedAt: Date.now() - 180000, running: true, cwd: '/work/shop', waiting: false, queued: 0 },
  { id: 'c3', agent: 'claude', slug: null, title: 'Check the footer', last: 'Done. All links work.', updatedAt: Date.now() - 420000, running: false, cwd: '/work/shop', waiting: true, queued: 0 }
];
const histories = {
  c1: [
    { kind: 'user', text: 'Tidy the pricing grid and keep it level on phones.' },
    { kind: 'thought', text: 'The cards use flex with a fixed gap. A three column grid keeps them level.' },
    { kind: 'plan', entries: [{ content: 'Read the pricing styles', status: 'done' }, { content: 'Use a three column grid', status: 'done' }] },
    { kind: 'tool', tool: { id: 't1', title: 'Edit src/styles/pricing.css', status: 'done' } },
    { kind: 'agent', text: 'The grid is in src/styles/pricing.css and stays level at 390 and 1280 px.' }
  ],
  c2: [
    { kind: 'user', text: 'Rewrite the hero so it fits on one screen.' },
    { kind: 'agent', text: 'I am editing Hero.tsx now.' }
  ],
  c3: [
    { kind: 'user', text: 'Check the footer links.' },
    { kind: 'agent', text: 'Done. All links work.' }
  ]
};
const users = new Map();
users.set(USER.email, USER);
const accessTokens = new Map();
const refreshTokens = new Map();
const codes = new Map();
const grants = new Map();

function issueSession(user) {
  const access = `at-${randomUUID()}`;
  const refresh = `rt-${randomUUID()}`;
  accessTokens.set(access, user);
  refreshTokens.set(refresh, user);
  return {
    access_token: access,
    refresh_token: refresh,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: user.id, email: user.email, user_metadata: { full_name: user.name } }
  };
}

function sendJson(res, status, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), ...headers });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve) => {
    const parts = [];
    req.on('data', (c) => parts.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(parts).toString('utf8');
      try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); }
    });
  });
}

function bearerUser(req) {
  const raw = req.headers.authorization ?? '';
  if (!raw.startsWith('Bearer ')) return null;
  return accessTokens.get(raw.slice(7)) ?? null;
}

function cookieOf(req) {
  const raw = req.headers.cookie ?? '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === 'feega_relay') return v.join('=');
  }
  return '';
}

const PAGE_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Demo Brand</title><style>
body{margin:0;background:#0b0b0b;color:#f2f2f2;font-family:-apple-system,system-ui,sans-serif}
header{display:flex;justify-content:space-between;align-items:center;padding:18px 22px;border-bottom:1px solid #262626}
.brand{font-weight:700;letter-spacing:-.4px}.pill{background:#ff5100;color:white;padding:9px 16px;border-radius:999px;font-weight:600}
main{padding:34px 22px;display:grid;gap:16px}.eyebrow{color:#ff8a3d;font-weight:600;font-size:13px;text-transform:uppercase;letter-spacing:.08em}
h1{font-size:38px;line-height:1.05;margin:0;letter-spacing:-1.2px}.lead{color:#a6a6a6;font-size:16px;line-height:1.45;margin:0}
.cards{display:grid;gap:12px;margin-top:14px}.card{background:#181818;border-radius:20px;padding:18px;border:1px solid #2b2b2b}
.card b{display:block;font-size:17px;margin-bottom:6px}.card span{color:#a6a6a6;font-size:13px}.foot{margin-top:8px;color:#8c8c8c;font-size:12px}
</style></head><body><header><div class="brand">Demo Brand</div><div class="pill">Get started</div></header><main>
<div class="eyebrow">Pricing</div><h1>One plan for every project.</h1><p class="lead">Local page served by the Feega test server and shown in the phone WKWebView.</p>
<div class="cards"><div class="card"><b>Starter</b><span>Everything you need to launch.</span></div><div class="card"><b>Team</b><span>Shared libraries, comments and boards.</span></div><div class="card"><b>Studio</b><span>Cloud machines and unlimited projects.</span></div></div>
<p class="foot">Served at ${BASE}</p></main></body></html>`;

const EDITOR_HTML = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Feega Editor</title><style>
body{margin:0;background:#111;color:#f1efe9;font-family:-apple-system,system-ui,sans-serif;display:flex;height:100vh}
aside{width:78px;background:#0b0b0b;border-right:1px solid #242424;padding:16px 10px;display:flex;flex-direction:column;gap:10px;align-items:center}
.dot{width:38px;height:38px;border-radius:12px;background:#1e1e1e}.dot.on{background:#2a5cff}
section{flex:1;padding:18px;display:flex;flex-direction:column;gap:14px}.bar{display:flex;gap:8px;align-items:center}.tab{padding:7px 12px;background:#1c1c1c;border-radius:8px;font-size:13px}
.stage{flex:1;border-radius:18px;background:linear-gradient(160deg,#181818,#0e0e0e);display:flex;align-items:center;justify-content:center;border:1px solid #262626}
.window{width:78%;height:66%;background:#f4f1ea;border-radius:14px;padding:26px;color:#111;box-shadow:0 24px 70px rgba(0,0,0,.45)}
.window h1{margin:0 0 10px;font-size:26px;letter-spacing:-.6px}.window p{color:#555;line-height:1.5}.cta{display:inline-block;margin-top:12px;background:#ff5100;color:#fff;padding:10px 16px;border-radius:999px;font-weight:600;font-size:13px}
</style></head><body><aside><div class="dot on"></div><div class="dot"></div><div class="dot"></div></aside><section><div class="bar"><div class="tab">shop</div><div class="tab">Pricing</div><div class="tab">Live</div></div><div class="stage"><div class="window"><h1>Pricing that fits every team</h1><p>This live page is rendered by the Feega editor host and shown in WKWebView.</p><span class="cta">Start free</span></div></div></section></body></html>`;

function upgradeWs(req, socket) {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const url = new URL(req.url, BASE);
  let buffer = Buffer.alloc(0);
  let upgradedReady = false;
  let chatsSent = false;
  const sendFrame = (text) => {
    const data = Buffer.from(text, 'utf8');
    let head;
    if (data.length < 126) head = Buffer.from([0x81, data.length]);
    else if (data.length < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(data.length, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(data.length), 2); }
    socket.write(Buffer.concat([head, data]));
  };
  const send = (obj) => sendFrame(JSON.stringify(obj));
  const close = () => { try { socket.write(Buffer.from([0x88, 0x02, 0x03, 0xE8])); } catch {} socket.end(); };

  if (url.pathname === '/phone') {
    setTimeout(() => { send({ kind: 'phone-enrolled', deviceId: 'dev-1', addresses: ['127.0.0.1'], port: PORT, label: 'MacBook Pro', local: '127.0.0.1' }); send({ kind: 'phone-ready', addresses: ['127.0.0.1'], port: PORT, label: 'MacBook Pro', local: '127.0.0.1' }); upgradedReady = true; }, 50);
  }

  const handle = (msg) => {
    const kind = msg.kind;
    if (kind === undefined) return;
    if (kind === 'owner-hello' || kind === 'owner-enroll') {
      const grant = msg.grant ?? '';
      if (grant.startsWith('grant-')) {
        grants.set(grant, true);
        send({ kind: 'owner-enrolled', deviceId: 'device-1' });
        send({ kind: 'owner-ready' });
      } else {
        send({ kind: 'owner-refused', reason: 'not-the-owner' });
      }
      return;
    }
    if (kind === 'phone-enroll') {
      send({ kind: 'phone-enrolled', deviceId: 'dev-1', addresses: ['127.0.0.1'], port: PORT, label: 'MacBook Pro', local: '127.0.0.1' });
      send({ kind: 'phone-ready', addresses: ['127.0.0.1'], port: PORT, label: 'MacBook Pro', local: '127.0.0.1' });
      return;
    }
    if (kind === 'ai-list') {
      send({ kind: 'ai-chats', active: null, chats });
      send({ kind: 'ai-agents', agents: [{ id: 'claude', label: 'Claude Code', installed: true, install: '' }, { id: 'codex', label: 'Codex', installed: true, install: '' }] });
      send({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Designer', role: 'Leads the team: UI, UX, copy, accessibility', provider: 'claude', state: 'active' }, { slug: 'developer', name: 'Developer', role: 'Builds and fixes what the page needs', provider: 'codex', state: 'active' }] });
      send({ kind: 'ai-policy', policy: 'ask' });
      return;
    }
    if (kind === 'agent-defs-list') {
      send({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Designer', role: 'Leads the team: UI, UX, copy, accessibility', provider: 'claude', state: 'active' }, { slug: 'developer', name: 'Developer', role: 'Builds and fixes what the page needs', provider: 'codex', state: 'active' }] });
      return;
    }
    if (kind === 'proposals-list') {
      send({ kind: 'proposals', proposals: [{ id: 'prop-1', agent: 'claude', title: 'Cut the pricing clicks', route: '/pricing', project: 'shop', files: 3, added: 48, removed: 31, summary: 'One slider.', note: 'Replaces plan, period and seat steps with one slider.', paths: ['src/routes/pricing.tsx', 'src/components/PriceSlider.tsx'], state: 'ready' }], overview: { shape: {} } });
      return;
    }
    if (kind === 'ai-open') {
      const chat = msg.chat;
      const items = histories[chat] ?? [];
      const state = chats.find((c) => c.id === chat)?.running ? 'busy' : 'idle';
      send({ kind: 'ai-chat', request: msg.request, chat, items, state });
      return;
    }
    if (kind === 'ai-start') {
      const id = `c-${randomUUID().slice(0, 8)}`;
      chats.unshift({ id, agent: msg.agent ?? 'claude', slug: msg.slug ?? null, title: 'New chat', last: '', updatedAt: Date.now(), running: false, cwd: '/work/shop', waiting: false, queued: 0 });
      histories[id] = [];
      send({ kind: 'ai-chat', request: msg.request, chat: id, items: [], state: 'idle' });
      return;
    }
    if (kind === 'ai-send') {
      const chat = msg.chat;
      const history = histories[chat] ?? (histories[chat] = []);
      history.push({ kind: 'user', text: msg.text ?? '' });
      const text = `Working on “${msg.text ?? ''}” in ${chat}.`;
      send({ kind: 'ai-state', chat, state: 'busy' });
      setTimeout(() => {
        send({ kind: 'ai-event', chat, event: { kind: 'text', text } });
        history.push({ kind: 'agent', text });
        const row = chats.find((c) => c.id === chat);
        if (row) { row.last = text; row.running = false; }
        send({ kind: 'ai-event', chat, event: { kind: 'done' } });
        send({ kind: 'ai-state', chat, state: 'idle' });
      }, 120);
      return;
    }
    if (kind === 'ai-queue') return;
    if (kind === 'ai-answer') {
      send({ kind: 'ai-event', chat: msg.chat, event: { kind: 'done' } });
      return;
    }
    if (kind === 'ai-cancel') {
      send({ kind: 'ai-state', chat: msg.chat, state: 'idle' });
      return;
    }
    if (kind === 'ai-rename') {
      const row = chats.find((c) => c.id === msg.chat);
      if (row) row.title = msg.title ?? row.title;
      send({ kind: 'ai-chats', active: null, chats });
      return;
    }
    if (kind === 'ai-delete') {
      chats = chats.filter((c) => c.id !== msg.chat);
      send({ kind: 'ai-chats', active: null, chats });
      return;
    }
    if (kind === 'agent-state-set') {
      send({ kind: 'agent-defs', agents: [{ slug: msg.slug, name: msg.slug, role: 'Updated', provider: 'claude', state: msg.state ?? 'active' }] });
      return;
    }
    if (kind === 'ai-policy') {
      send({ kind: 'ai-policy', policy: msg.policy ?? 'ask' });
      return;
    }
    if (kind === 'files-find') {
      send({ kind: 'files-found', request: msg.request, files: ['src/routes/pricing.tsx', 'src/styles/pricing.css', 'src/components/PriceSlider.tsx'] });
      return;
    }
    if (kind === 'boards') {
      send({ kind: 'boards-reply', id: typeof msg.id === 'number' ? msg.id : 0, ok: true, boards: [{ id: 'b1', title: 'Pricing', items: [{ id: 'i1', kind: 'text', name: 'Headline', content: 'Pricing', x: 0, y: 0, w: 100, h: 40 }] }] });
      return;
    }
    if (kind === 'import-list') {
      send({ kind: 'import-sessions', rows: [{ source: 'claude-code', id: 'cc1', title: 'Fix the pricing grid', at: Date.now(), count: 4, agent: 'claude' }] });
      return;
    }
    if (kind === 'phone-ping') {
      send({ kind: 'phone-pong' });
      return;
    }
  };

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const b0 = buffer[0];
      const b1 = buffer[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let at = 2;
      if (len === 126) { if (buffer.length < 4) return; len = buffer.readUInt16BE(2); at = 4; }
      else if (len === 127) { if (buffer.length < 10) return; len = Number(buffer.readBigUInt64BE(2)); at = 10; }
      const maskLen = masked ? 4 : 0;
      if (buffer.length < at + maskLen + len) return;
      const mask = masked ? buffer.subarray(at, at + 4) : null;
      const payload = Buffer.from(buffer.subarray(at + maskLen, at + maskLen + len));
      if (mask) { for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4]; }
      buffer = buffer.subarray(at + maskLen + len);
      if (opcode === 8) { close(); return; }
      if (opcode === 9) { socket.write(Buffer.from([0x8a, 0x00])); continue; }
      if (opcode === 1 || opcode === 2) {
        const text = payload.toString('utf8');
        try { handle(JSON.parse(text)); } catch (err) { console.error('ws bad message', err.message); }
      }
    }
  });
  socket.on('error', () => {});
  setTimeout(() => { if (!upgradedReady && !grants.size) upgradedReady = true; }, 10);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, BASE);
  const path = url.pathname;
  console.log(`${req.method} ${path}${url.search}`);
  if (req.method === 'GET' && (path === '/' || path === '/app' || path === '/demo' || path === '/pricing')) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(PAGE_HTML);
    return;
  }
  if (req.method === 'GET' && path === '/editor') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(EDITOR_HTML);
    return;
  }
  if (path === '/auth/v1/token' && req.method === 'POST') {
    const body = await readBody(req);
    const grant = url.searchParams.get('grant_type');
    if (grant === 'password') {
      const user = users.get(String(body.email ?? '').trim().toLowerCase());
      if (!user || user.password !== body.password) {
        sendJson(res, 400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
        return;
      }
      sendJson(res, 200, issueSession(user));
      return;
    }
    if (grant === 'refresh_token') {
      const user = refreshTokens.get(body.refresh_token);
      if (!user) { sendJson(res, 400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }); return; }
      sendJson(res, 200, issueSession(user));
      return;
    }
    if (grant === 'pkce') {
      const code = body.auth_code ?? body.code;
      const user = codes.get(code);
      if (!user) { sendJson(res, 400, { error_code: 'invalid_grant', msg: 'Invalid code' }); return; }
      codes.delete(code);
      sendJson(res, 200, issueSession(user));
      return;
    }
    sendJson(res, 400, { error_code: 'unsupported_grant_type', msg: 'Unsupported grant' });
    return;
  }
  if (path === '/auth/v1/signup' && req.method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!email.includes('@') || String(body.password ?? '').length < 6) {
      sendJson(res, 400, { error_code: 'weak_password', msg: 'Password should be at least 6 characters.' });
      return;
    }
    let user = users.get(email);
    if (!user) {
      user = { id: `u-${randomUUID().slice(0, 6)}`, email, password: body.password, name: email.split('@')[0] };
      users.set(email, user);
    }
    sendJson(res, 200, issueSession(user));
    return;
  }
  if ((path === '/auth/v1/recover' || path === '/auth/v1/otp') && req.method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email ?? '').trim().toLowerCase();
    const user = users.get(email);
    if (user) codes.set('code-123', user);
    sendJson(res, 200, {});
    return;
  }
  if (path === '/auth/v1/user' && req.method === 'PUT') {
    const user = bearerUser(req);
    if (!user) { sendJson(res, 401, { msg: 'Unauthorized' }); return; }
    const body = await readBody(req);
    if (typeof body.password === 'string' && body.password.length < 6) {
      sendJson(res, 400, { error_code: 'weak_password', msg: 'Password should be at least 6 characters.' });
      return;
    }
    if (typeof body.password === 'string') user.password = body.password;
    sendJson(res, 200, { id: user.id, email: user.email });
    return;
  }
  if (path === '/auth/v1/user' && req.method === 'GET') {
    const user = bearerUser(req);
    if (!user) { sendJson(res, 401, { msg: 'Unauthorized' }); return; }
    sendJson(res, 200, { id: user.id, email: user.email });
    return;
  }
  if (path === '/api/v1/me/bootstrap' && req.method === 'GET') {
    const user = bearerUser(req);
    if (!user) { sendJson(res, 401, { error: 'unauthorized' }); return; }
    sendJson(res, 200, { data: { user: { id: user.id, email: user.email }, shell: { profile: { name: user.name, email: user.email, avatarUrl: null }, org: ORG }, flags: {} } });
    return;
  }
  if (path === '/api/v1/projects' && req.method === 'GET') {
    if (!bearerUser(req)) { sendJson(res, 401, { error: 'unauthorized' }); return; }
    sendJson(res, 200, { projects });
    return;
  }
  if (path === '/api/v1/hosts' && req.method === 'GET') {
    if (!bearerUser(req)) { sendJson(res, 401, { error: 'unauthorized' }); return; }
    sendJson(res, 200, { machines: hosts });
    return;
  }
  const attachMatch = path.match(/^\/api\/v1\/hosts\/([^/]+)\/attach$/);
  if (attachMatch && req.method === 'POST') {
    const user = bearerUser(req);
    if (!user) { sendJson(res, 401, { error: 'unauthorized' }); return; }
    const hostId = decodeURIComponent(attachMatch[1]);
    const ticket = randomUUID();
    const grant = `grant-${hostId}`;
    grants.set(grant, true);
    sendJson(res, 200, { url: `${BASE}/relay/${encodeURIComponent(hostId)}/ticket?token=${ticket}`, role: 'owner', expiresIn: 60, hostKey: null, ownerGrant: grant });
    return;
  }
  const relayMatch = path.match(/^\/relay\/([^/]+)\/ticket$/);
  if (relayMatch && req.method === 'GET') {
    res.writeHead(302, { 'set-cookie': `feega_relay=ok-${relayMatch[1]}; Path=/; HttpOnly`, location: `${BASE}/app` });
    res.end();
    return;
  }
  if (path === '/api/v1/mobile/session' && req.method === 'POST') {
    const user = bearerUser(req);
    if (!user) { sendJson(res, 401, { error: 'unauthorized' }); return; }
    const body = await readBody(req);
    const sid = body.sid ?? body.host ?? 'demo';
    sendJson(res, 200, { url: `${BASE}/editor?sid=${encodeURIComponent(sid)}`, editorOrigin: BASE });
    return;
  }
  if (path === '/api/cloud/sandbox/open' && req.method === 'POST') {
    const user = bearerUser(req);
    if (!user) { sendJson(res, 401, { error: 'unauthorized' }); return; }
    const body = await readBody(req);
    const project = projects.find((p) => p.id === body.project) ?? projects[0];
    sendJson(res, 200, { outcome: 'joined', sid: `sid-${project.id}` });
    return;
  }
  if (path === '/api/cloud/sandbox/status' && req.method === 'GET') {
    const user = bearerUser(req);
    if (!user) { sendJson(res, 401, { error: 'unauthorized' }); return; }
    const pid = url.searchParams.get('project') ?? 'p1';
    sendJson(res, 200, { state: 'running', sid: `sid-${pid}` });
    return;
  }
  if (path === '/api/cloud/sandbox/apps' && req.method === 'GET') {
    const user = bearerUser(req);
    if (!user) { sendJson(res, 401, { error: 'unauthorized' }); return; }
    sendJson(res, 200, { apps: [{ app: '.', name: 'shop', framework: 'SvelteKit' }] });
    return;
  }
  if (path === '/api/v1/me/account' && req.method === 'DELETE') {
    const user = bearerUser(req);
    if (!user) { sendJson(res, 401, { error: 'unauthorized' }); return; }
    const body = await readBody(req);
    if (body.confirm !== 'DELETE') { sendJson(res, 400, { error: 'confirm' }); return; }
    sendJson(res, 200, { ok: true });
    return;
  }
  if (path === '/api/cloud/sandbox/stop' && req.method === 'POST') {
    sendJson(res, 200, { ok: true });
    return;
  }
  sendJson(res, 404, { error: 'not found', path });
});

server.on('upgrade', (req, socket) => {
  const url = new URL(req.url, BASE);
  console.log(`UPGRADE ${url.pathname}`);
  if (url.pathname === '/feega-host') {
    const cookie = cookieOf(req);
    if (!cookie.startsWith('ok-')) { socket.destroy(); return; }
    upgradeWs(req, socket);
    return;
  }
  if (url.pathname === '/phone') {
    upgradeWs(req, socket);
    return;
  }
  socket.destroy();
});

server.listen(PORT, HOST, () => console.log(`fake server ${BASE}`));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));
