'use strict';
/* Who Streamed? — game server.
   Serves the client from ./public and runs rooms over WebSocket (/ws).
   The server is the source of truth: it holds each player's song pool, picks rounds,
   collects votes, scores and runs the timers. Players only ever see other people's
   songs when one comes up in a round. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 8888;
const CLIENT_ID = (process.env.SPOTIFY_CLIENT_ID || '').trim();
const CLIENT_SECRET = (process.env.SPOTIFY_CLIENT_SECRET || '').trim();
const SEARCH_OK = !!(CLIENT_ID && CLIENT_SECRET);
const PUB = path.join(__dirname, 'public');
// Overridable only so tests can point at a mock Spotify.
const ACCOUNTS_URL = process.env.SPOTIFY_ACCOUNTS_URL || 'https://accounts.spotify.com';
const API_URL = process.env.SPOTIFY_API_URL || 'https://api.spotify.com';

const DROP_MS = 4500;       // "next song" card; owner may swap during this
const REVEAL_MS = 14000;    // reveal screen before auto-advance
const MAX_PLAYERS = 12;
const ROOM_TTL_MS = 10 * 60 * 1000;
const TYPES = ['who', 'repeat', 'guilty', 'shared', 'lie'];
const ITYPES = ['decoy', 'mole', 'findyours'];   // Impostor mode rounds
const DECOY = '__decoy';
const REACTS = ['LOL', 'OMG', 'FIRE', 'RIP', 'GG', 'SUS'];
const SRCS = ['short', 'medium', 'long', 'recent', 'liked', 'playlist', 'pick'];
const AVK = { skin: 12, hair: 25, hairColor: 16, eyes: 14, mouth: 13, face: 14, extra: 25, outfit: 18, shirt: 16, accent: 16, flair: 19, bg: 16 };
const BOTS = [
  { name: 'Pop Penny', artists: ['Sabrina Carpenter', 'Chappell Roan', 'Olivia Rodrigo', 'Dua Lipa'] },
  { name: 'Rap Ray', artists: ['Kendrick Lamar', 'Doechii', 'Tyler, The Creator', 'Travis Scott'] },
  { name: 'Indie Iris', artists: ['Phoebe Bridgers', 'Mitski', 'Clairo', 'Japanese Breakfast'] },
  { name: 'Metal Max', artists: ['Sleep Token', 'Metallica', 'Spiritbox', 'Bring Me The Horizon'] },
  { name: 'Country Cass', artists: ['Zach Bryan', 'Kacey Musgraves', 'Morgan Wallen', 'Shaboozey'] },
  { name: 'House Hugo', artists: ['Fred again..', 'Disclosure', 'Kaytranada', 'Fisher'] }
];

/* ---------- static files ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://local');
  if (url.pathname === '/config') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ clientId: CLIENT_ID, search: SEARCH_OK }));
  }
  if (url.pathname === '/health') { res.writeHead(200); return res.end('ok'); }
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

/* ---------- helpers ---------- */
const rint = n => crypto.randomInt(n);
const pick = a => a[rint(a.length)];
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rint(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const weighted = opts => { let r = Math.random() * opts.reduce((s, o) => s + o[1], 0); for (const o of opts) { if ((r -= o[1]) < 0) return o[0]; } return opts[0][0]; };
const str = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);
const okId = s => typeof s === 'string' && /^[A-Za-z0-9]{8,40}$/.test(s);
const randomAvatar = () => Object.fromEntries(Object.entries(AVK).map(([k, n]) => [k, rint(n)]));
function cleanAvatar(a) {
  const out = {};
  for (const [k, n] of Object.entries(AVK)) { const v = Math.floor(+((a || {})[k])); out[k] = Number.isFinite(v) && v >= 0 && v < n ? v : 0; }
  return out;
}
function cleanTrack(t) {
  if (!t || typeof t !== 'object' || !okId(t.id)) return null;
  const src = (Array.isArray(t.src) ? t.src : []).filter(s => SRCS.includes(s)).slice(0, 6);
  if (!src.length) src.push('pick');
  const rank = {};
  for (const s of src) { const r = Math.floor(+((t.rank || {})[s])); rank[s] = Number.isFinite(r) ? Math.max(0, Math.min(99, r)) : 0; }
  const art = str(t.art, 300);
  return { id: t.id, name: str(t.name, 120) || 'Unknown song', artists: str(t.artists, 160), a0: str(t.a0, 80), art: /^https:\/\/[a-z0-9.-]+\.scdn\.co\//i.test(art) ? art : '', src, rank };
}
const toTrack = (t, src, rank) => (t && t.id) ? cleanTrack({
  id: t.id, name: t.name, artists: (t.artists || []).map(a => a.name).join(', '), a0: (t.artists || [])[0]?.name || '',
  art: (t.album?.images?.[1] || t.album?.images?.[0])?.url || '', src: [src], rank: { [src]: rank }
}) : null;
const pub = t => t && { id: t.id, name: t.name, artists: t.artists, art: t.art };
const SRCL = { short: 'top songs this month', medium: 'top songs (last 6 months)', long: 'all-time top songs', recent: 'Recently played', liked: 'In their Liked Songs', playlist: 'From a playlist they shared', pick: 'Picked by hand' };
function srcLine(t) {
  const s = ['short', 'medium', 'long', 'liked', 'recent', 'playlist', 'pick'].find(x => t.src.includes(x)) || 'pick';
  return ['short', 'medium', 'long'].includes(s) ? `#${(t.rank[s] ?? 0) + 1} in their ${SRCL[s]}` : SRCL[s];
}

/* ---------- Spotify (client credentials: search + bots) ---------- */
let cc = { token: '', exp: 0 };
async function ccToken() {
  if (Date.now() < cc.exp - 60000) return cc.token;
  const r = await fetch(ACCOUNTS_URL + '/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(CLIENT_ID + ':' + CLIENT_SECRET).toString('base64') },
    body: 'grant_type=client_credentials'
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Spotify token: ' + (j.error_description || j.error || r.status));
  cc = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return cc.token;
}
async function spSearch(q, limit = 10, src = 'pick') {
  const t = await ccToken();
  const r = await fetch(`${API_URL}/v1/search?type=track&limit=${limit}&q=${encodeURIComponent(q)}`, { headers: { Authorization: 'Bearer ' + t } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Spotify search: ' + (j.error?.message || r.status));
  return (j.tracks?.items || []).map((x, k) => toTrack(x, src, k)).filter(Boolean);
}

// Public playlists, read with the app's own credentials (no player login, so no allowlist).
function playlistId(input) {
  const s = String(input || '').trim();
  const m = s.match(/playlist[/:]([A-Za-z0-9]{10,40})/) || s.match(/^([A-Za-z0-9]{22})$/);
  return m ? m[1] : null;
}
async function spGet(path, token) {
  const r = await fetch(API_URL + path, { headers: { Authorization: 'Bearer ' + token } });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
}
async function spPlaylist(id) {
  const t = await ccToken();
  const meta = await spGet(`/v1/playlists/${id}?fields=name,owner(display_name)`, t);
  if (!meta.ok) {
    const e = new Error(meta.status === 404 ? 'not-found' : meta.status === 403 ? 'forbidden' : 'spotify-' + meta.status);
    e.code = meta.status; throw e;
  }
  const tracks = [];
  let base = `/v1/playlists/${id}/items`;   // current endpoint (Feb 2026); older apps used /tracks
  for (let offset = 0; offset < 200; offset += 50) {
    let page = await spGet(`${base}?limit=50&offset=${offset}`, t);
    if (!page.ok && page.status === 404 && offset === 0) { base = `/v1/playlists/${id}/tracks`; page = await spGet(`${base}?limit=50&offset=${offset}`, t); }
    if (!page.ok) { const e = new Error(page.status === 403 ? 'forbidden' : 'spotify-' + page.status); e.code = page.status; throw e; }
    const items = page.j.items || [];
    items.forEach(it => {
      const tr = it.item || it.track;
      if (tr && tr.type !== 'episode' && !tr.is_local) { const x = toTrack(tr, 'playlist', tracks.length); if (x) tracks.push(x); }
    });
    if (!page.j.next || items.length < 50) break;
  }
  const seen = new Set();
  return { name: String(meta.j.name || 'Playlist').slice(0, 100), owner: String(meta.j.owner?.display_name || '').slice(0, 60), tracks: tracks.filter(x => !seen.has(x.id) && seen.add(x.id)) };
}

/* ---------- rooms ---------- */
const rooms = new Map();
const newCode = () => { const A = 'BCDFGHJKLMNPQRSTVWXZ'; let c; do { c = Array.from({ length: 4 }, () => A[rint(A.length)]).join(''); } while (rooms.has(c)); return c; };
const send = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
const humans = room => [...room.players.values()].filter(p => !p.bot);
const active = room => [...room.players.values()].filter(p => p.bot || p.connected);

function makeRoom() {
  const room = { code: newCode(), hostId: null, players: new Map(), settings: { mode: 'classic', rounds: 10, timer: 20, audio: 'all', types: Object.fromEntries(TYPES.map(t => [t, true])), itypes: Object.fromEntries(ITYPES.map(t => [t, true])) }, game: null, timer: null, seq: 0, cleanup: null };
  rooms.set(room.code, room);
  return room;
}
function addPlayer(room, pid, key, name, avatar, bot = false) {
  const p = { id: pid, key, name: str(name, 16) || 'Player', avatar: cleanAvatar(avatar), ws: null, connected: false, bot, tracks: [], source: '', vetoes: 2, lastReact: 0, lastSearch: 0 };
  room.players.set(pid, p);
  if (!room.hostId) room.hostId = pid;
  if (room.game) ensureStats(room.game, pid);
  return p;
}
function attach(ws, room, p) {
  if (p.ws && p.ws !== ws) { send(p.ws, { t: 'replaced' }); try { p.ws.close(); } catch {} }
  p.ws = ws; p.connected = true;
  ws.ctx = { code: room.code, pid: p.id };
  clearTimeout(room.cleanup); room.cleanup = null;
  if (!room.players.get(room.hostId)?.connected) room.hostId = p.id;
  broadcast(room);
}
function fixHost(room) {
  const h = room.players.get(room.hostId);
  if (h && h.connected) return;
  const next = humans(room).find(p => p.connected);
  if (next) room.hostId = next.id;
}
function detach(ws) {
  const ctx = ws.ctx; if (!ctx) return;
  const room = rooms.get(ctx.code); if (!room) return;
  const p = room.players.get(ctx.pid);
  if (!p || p.ws !== ws) return;
  p.ws = null; p.connected = false;
  fixHost(room);
  if (!humans(room).some(x => x.connected)) {
    room.cleanup = setTimeout(() => destroy(room), ROOM_TTL_MS);
  } else if (room.game?.phase === 'vote' && allVoted(room)) endVote(room);
  broadcast(room);
}
function removePlayer(room, pid) {
  room.players.delete(pid);
  if (!humans(room).length) return destroy(room);
  fixHost(room);
  if (room.game?.phase === 'vote' && allVoted(room)) endVote(room);
  broadcast(room);
}
function destroy(room) { clearTimeout(room.timer); clearTimeout(room.cleanup); room.seq++; rooms.delete(room.code); }
function later(room, ms, fn) {
  clearTimeout(room.timer);
  const seq = ++room.seq;
  room.timer = setTimeout(() => { if (room.seq === seq && rooms.get(room.code) === room) fn(); }, ms);
}

/* ---------- per-player view ---------- */
function view(room, pid) {
  const G = room.game, me = room.players.get(pid);
  const v = {
    t: 'state', now: Date.now(), code: room.code, you: pid, hostId: room.hostId, settings: room.settings, search: SEARCH_OK,
    phase: G ? G.phase : 'lobby',
    players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, avatar: p.avatar, connected: p.connected || p.bot, bot: p.bot, songs: p.tracks.length, source: p.source })),
    mine: { count: me.tracks.length, source: me.source, vetoes: me.vetoes }
  };
  if (!G) return v;
  Object.assign(v, { round: G.round, total: G.total, scores: G.scores, deadline: G.deadline });
  const c = G.cur;
  if (c && G.phase !== 'final') {
    v.cur = { type: c.type, subject: c.subject || null, ownersCount: c.owners.length, voted: Object.keys(c.votes) };
    if (c.type === 'mole' && G.phase !== 'reveal') v.cur.role = pid === c.owners[0] ? 'owner' : pid === c.mole ? 'impostor' : 'detective';
    if (c.type === 'findyours') v.cur.voters = Object.keys(c.lineups);
    if (G.phase !== 'drop') {
      v.cur.track = c.track ? pub(c.track) : null;
      v.cur.items = c.type === 'findyours' ? (c.lineups[pid] || []).map(pub) : c.items ? c.items.map(i => pub(i.t)) : null;
      v.cur.myVote = c.votes[pid]?.v ?? null;
    }
    if (G.phase === 'reveal') {
      v.cur.owners = c.owners;
      v.cur.lines = c.type === 'lie' ? { [c.owners[0]]: srcLine(c.items.find(i => i.t.id === c.fake).t) } : Object.fromEntries(c.owners.map(o => [o, srcLine(c.per[o])]));
      if (c.type === 'decoy') { v.cur.decoy = c.decoy; v.cur.fan = c.fan || null; }
      if (c.type === 'mole') v.cur.mole = c.mole;
      if (c.type === 'findyours') {
        v.cur.mine = Object.fromEntries(Object.entries(c.mine).map(([k, t]) => [k, pub(t)]));
        v.cur.names = Object.fromEntries(Object.values(c.lineups).flat().map(t => [t.id, t.name]));
      }
      v.cur.fake = c.fake || null;
      v.cur.votes = Object.fromEntries(Object.entries(c.votes).map(([k, x]) => [k, x.v]));
      v.cur.res = c.res;
      v.prevScores = G.prevScores;
    }
  }
  if (G.phase === 'final') v.final = G.final;
  return v;
}
function broadcast(room) { for (const p of room.players.values()) if (p.ws) send(p.ws, view(room, p.id)); }

/* ---------- game ---------- */
function ensureStats(G, pid) {
  if (!(pid in G.scores)) G.scores[pid] = 0;
  G.st[pid] ||= { correct: 0, owned: 0, seen: 0, fooled: 0, times: [] };
}
function poolMap(room) {
  const m = new Map();
  for (const p of room.players.values()) for (const t of p.tracks) {
    let e = m.get(t.id);
    if (!e) { e = { t, owners: [], per: {} }; m.set(t.id, e); }
    if (!e.owners.includes(p.id)) e.owners.push(p.id);
    e.per[p.id] = t;
  }
  return m;
}
function makeRound(room) {
  const G = room.game, m = poolMap(room);
  const free = [...m.values()].filter(e => !G.used.includes(e.t.id));
  const single = free.filter(e => e.owners.length === 1), multi = free.filter(e => e.owners.length > 1);
  const own = e => e.per[e.owners[0]];
  const rep = single.filter(e => own(e).src.includes('short') && own(e).rank.short < 10);
  const perArtist = {}, artistOwners = {};
  for (const e of m.values()) for (const o of e.owners) {
    perArtist[o + '|' + e.t.a0] = (perArtist[o + '|' + e.t.a0] || 0) + 1;
    (artistOwners[e.t.a0] ||= new Set()).add(o);
  }
  const gp = single.filter(e => perArtist[e.owners[0] + '|' + e.t.a0] === 1 && artistOwners[e.t.a0].size === 1 && !own(e).src.includes('short'));
  const liars = [...room.players.values()].filter(p => single.filter(e => e.owners[0] === p.id).length >= 2 && single.some(e => e.owners[0] !== p.id));
  const on = room.settings.types;
  const all = [];
  if (single.length) all.push(['who', 4]);
  if (rep.length) all.push(['repeat', 2]);
  if (gp.length && G.round > 0) all.push(['guilty', 2]);
  if (multi.length) all.push(['shared', 2]);
  if (liars.length && G.round > 0) all.push(['lie', 2]);
  if (!all.length) return null;
  const opts = all.filter(o => on[o[0]]).length ? all.filter(o => on[o[0]]) : all;
  let type = weighted(opts);
  if (type === G.lastType && opts.length > 1) type = weighted(opts);
  let c;
  if (type === 'lie') {
    const subj = pick(liars);
    const real = shuffle(single.filter(e => e.owners[0] === subj.id)).slice(0, 2);
    const fake = pick(single.filter(e => e.owners[0] !== subj.id));
    c = { type, subject: subj.id, owners: [fake.owners[0]], fake: fake.t.id, items: shuffle([...real, fake]).map(e => ({ t: own(e), owner: e.owners[0] })) };
    G.used.push(...real.map(e => e.t.id), fake.t.id);
  } else {
    const e = pick({ who: single, repeat: rep, guilty: gp, shared: multi }[type]);
    c = { type, track: type === 'shared' ? e.t : own(e), owners: [...e.owners], per: e.per };
    G.used.push(e.t.id);
  }
  G.lastType = type;
  c.votes = {};
  return c;
}
// Decoys: songs by artists people in the room listen to, that nobody in the room has.
async function buildDecoys(room) {
  const have = new Set(), fans = {};
  for (const p of room.players.values()) for (const t of p.tracks) { have.add(t.id); if (t.a0) (fans[t.a0] ||= new Set()).add(p.id); }
  const artists = shuffle(Object.keys(fans)).slice(0, 8);
  const lists = await Promise.all(artists.map(a => spSearch(`artist:"${a}"`, 10).catch(() => [])));
  const out = [];
  lists.forEach((ts, i) => shuffle(ts.filter(t => !have.has(t.id))).slice(0, 3).forEach(t => { have.add(t.id); out.push({ t, fan: pick([...fans[artists[i]]]) }); }));
  return shuffle(out);
}
function makeImpostorRound(room) {
  const G = room.game, m = poolMap(room), players = [...room.players.values()];
  const free = [...m.values()].filter(e => !G.used.includes(e.t.id));
  const single = free.filter(e => e.owners.length === 1);
  const own = e => e.per[e.owners[0]];
  const decoys = (G.decoys || []).filter(d => !G.used.includes(d.t.id));
  const withSongs = players.filter(p => p.tracks.some(t => !G.used.includes(t.id)));
  const all = [];
  if (single.length || decoys.length) all.push(['decoy', 3]);
  if (single.length && players.length >= 3) all.push(['mole', 3]);
  if (withSongs.length >= 2) all.push(['findyours', 2]);
  if (!all.length) return null;
  const on = room.settings.itypes, opts = all.filter(o => on[o[0]]).length ? all.filter(o => on[o[0]]) : all;
  let type = weighted(opts);
  if (type === G.lastType && opts.length > 1) type = weighted(opts);
  let c;
  if (type === 'decoy') {
    if (decoys.length && (!single.length || Math.random() < .4)) { const d = pick(decoys); c = { type, decoy: true, track: d.t, fan: d.fan, owners: [], per: {} }; G.used.push(d.t.id); }
    else { const e = pick(single); c = { type, decoy: false, track: own(e), owners: [...e.owners], per: e.per }; G.used.push(e.t.id); }
  } else if (type === 'mole') {
    const e = pick(single), o = e.owners[0];
    const cands = players.filter(p => p.id !== o && !p.bot && p.connected);
    const imp = pick(cands.length ? cands : players.filter(p => p.id !== o));
    c = { type, track: own(e), owners: [o], per: e.per, mole: imp.id };
    G.used.push(e.t.id);
  } else {
    const lineups = {}, mine = {};
    for (const p of withSongs) {
      const mineT = pick(p.tracks.filter(t => !G.used.includes(t.id)));
      const others = shuffle([...m.values()].filter(e => !e.owners.includes(p.id)).map(e => e.t)).slice(0, 3);
      if (!mineT || !others.length) continue;
      lineups[p.id] = shuffle([mineT, ...others]); mine[p.id] = mineT;
    }
    if (!Object.keys(lineups).length) return null;
    Object.values(mine).forEach(t => G.used.push(t.id));
    c = { type, lineups, mine, owners: [], per: {} };
  }
  G.lastType = type;
  c.votes = {};
  return c;
}
function startGame(room) {
  const ready = [...room.players.values()].filter(p => p.tracks.length >= 3);
  if (ready.length < 2) return 'You need at least 2 players with 3 or more songs each.';
  const G = { mode: room.settings.mode, round: 0, total: room.settings.rounds, scores: {}, prevScores: {}, st: {}, used: [], cur: null, phase: 'drop', deadline: 0, lastType: '', decoys: [] };
  for (const p of room.players.values()) { ensureStats(G, p.id); p.vetoes = 2; }
  room.game = G;
  if (G.mode === 'impostor' && room.settings.itypes.decoy && SEARCH_OK) {
    // fetch decoys first; the lobby shows a short "mixing in decoys" screen
    G.phase = 'prep'; broadcast(room);
    Promise.race([buildDecoys(room).catch(() => []), new Promise(r => setTimeout(() => r([]), 8000))])
      .then(d => { G.decoys = d; if (room.game === G && G.phase === 'prep') nextRound(room); });
  } else nextRound(room);
  return '';
}
function nextRound(room) {
  const G = room.game;
  if (G.round >= G.total) return endGame(room);
  const c = G.mode === 'impostor' ? makeImpostorRound(room) : makeRound(room);
  if (!c) return endGame(room);
  G.round++; G.cur = c; G.phase = 'drop'; G.deadline = Date.now() + DROP_MS;
  // private swap offer for single-owner rounds
  if (['who', 'repeat', 'guilty'].includes(c.type)) {
    const o = room.players.get(c.owners[0]);
    if (o && !o.bot && o.vetoes > 0) { c.offerTo = o.id; send(o.ws, { t: 'vetoOffer', round: G.round, track: pub(c.track), vetoes: o.vetoes }); }
  }
  later(room, DROP_MS, () => beginVote(room));
  broadcast(room);
}
function beginVote(room) {
  const G = room.game, c = G.cur, T = room.settings.timer * 1000;
  G.phase = 'vote'; c.voteStart = Date.now(); c.voteEnd = c.voteStart + T; G.deadline = c.voteEnd;
  later(room, T, () => endVote(room));
  const round = G.round;
  for (const b of [...room.players.values()].filter(p => p.bot)) {
    setTimeout(() => {
      if (room.game !== G || G.round !== round || G.phase !== 'vote') return;
      let v;
      if (c.type === 'shared') v = shuffle([...room.players.keys()].filter(x => x !== b.id)).slice(0, c.owners.length);
      else if (c.type === 'lie') v = pick(c.items).t.id;
      else if (c.type === 'findyours') { if (!c.lineups[b.id]) return; v = pick(c.lineups[b.id]).id; }
      else if (c.type === 'decoy') v = Math.random() < .25 ? DECOY : pick([...room.players.keys()]);
      else v = pick([...room.players.keys()]);
      c.votes[b.id] = { v, at: Date.now() };
      if (allVoted(room)) endVote(room); else broadcast(room);
    }, 1500 + rint(Math.max(1000, Math.min(T - 2500, 9000))));
  }
  broadcast(room);
}
function allVoted(room) { const c = room.game.cur; const a = active(room).filter(p => c.type !== 'findyours' || c.lineups[p.id]); return a.length > 0 && a.every(p => c.votes[p.id]); }
function endVote(room) {
  const G = room.game; if (G.phase !== 'vote') return;
  G.prevScores = { ...G.scores };
  score(room);
  G.phase = 'reveal'; G.deadline = Date.now() + REVEAL_MS;
  later(room, REVEAL_MS, () => nextRound(room));
  broadcast(room);
}
function score(room) {
  const G = room.game, c = G.cur, res = {}, ids = [...room.players.keys()];
  ids.forEach(id => ensureStats(G, id));
  const T = room.settings.timer * 1000;
  const speed = pid => { const vt = c.votes[pid]; return vt ? Math.round(40 * Math.max(0, Math.min(1, (c.voteEnd - vt.at) / T))) : 0; };
  const add = (pid, pts, note, ok) => { res[pid] ||= { pts: 0, notes: [], ok: null }; res[pid].pts += pts; if (note) res[pid].notes.push(note); if (ok !== undefined) res[pid].ok = ok; };
  const correct = pid => { G.st[pid].correct++; G.st[pid].times.push(c.votes[pid].at - c.voteStart); };
  if (c.type === 'shared') {
    for (const v of ids) {
      const truth = c.owners.filter(x => x !== v), sel = (c.votes[v]?.v || []).filter(x => x !== v);
      const good = sel.filter(x => truth.includes(x)).length, bad = sel.length - good;
      const full = truth.length > 0 && good === truth.length && !bad;
      add(v, Math.max(0, good * 60 - bad * 30) + (full ? 50 : 0), full ? 'Found everyone' : (good ? `${good} of ${truth.length} found` : ''), good > 0);
      if (good) correct(v);
    }
  } else if (c.type === 'lie') {
    let n = 0;
    for (const v of ids) {
      if (v === c.subject) { add(v, 0, 'Their round', null); continue; }
      if (v === c.owners[0]) { add(v, 0, 'The fake was theirs', null); continue; }
      if (c.votes[v]?.v === c.fake) { const s = speed(v); add(v, 100 + s, s ? `+${s} speed` : 'Spotted the fake', true); correct(v); n++; }
      else add(v, 0, c.votes[v] ? '' : 'No vote', false);
    }
    if (!n) add(c.subject, 75, 'Fooled everyone');
  } else if (c.type === 'decoy') {
    const o = c.owners[0];
    for (const v of ids) {
      const vote = c.votes[v]?.v;
      if (c.decoy) {
        if (vote === DECOY) { const s = speed(v); add(v, 100 + s, 'Caught the decoy' + (s ? ` · +${s} speed` : ''), true); correct(v); }
        else if (vote === v) add(v, -50, 'Claimed a fake', false);
        else add(v, 0, vote ? '' : 'No vote', false);
      } else if (v === o) {
        if (vote === o) add(v, 100, 'Claimed their song', true);
        else if (vote === DECOY) add(v, -50, 'Called their own song a decoy', false);
        else add(v, 0, vote ? 'Disowned their song' : 'No vote', false);
      } else if (vote === o) { const s = speed(v); add(v, 100 + s, s ? `+${s} speed` : '', true); correct(v); }
      else if (vote === v) add(v, -50, 'Claimed it, but it was not theirs', false);
      else add(v, 0, vote ? '' : 'No vote', false);
    }
    if (!c.decoy) { const elig = ids.filter(x => x !== o), right = elig.filter(x => c.votes[x]?.v === o); G.st[o].owned++; G.st[o].seen += elig.length; G.st[o].fooled += elig.length - right.length; }
  } else if (c.type === 'mole') {
    const o = c.owners[0], imp = c.mole;
    let fooled = 0, missed = 0;
    for (const v of ids) {
      if (v === o || v === imp) continue;
      const vote = c.votes[v]?.v;
      if (vote === o) { const s = speed(v); add(v, 100 + s, s ? `+${s} speed` : 'Found the owner', true); correct(v); }
      else { missed++; if (vote === imp) { fooled++; add(v, 0, 'Fooled by the impostor', false); } else add(v, 0, vote ? '' : 'No vote', false); }
    }
    add(imp, 75 * fooled, fooled ? `Impostor: fooled ${fooled}` : 'Impostor: nobody bought it', null);
    add(o, 50 * missed, missed ? `Owner: hidden from ${missed}` : 'Owner: got found', null);
  } else if (c.type === 'findyours') {
    const ownerOf = id => [...room.players.values()].find(p => p.tracks.some(t => t.id === id))?.id;
    for (const v of ids) {
      if (!c.lineups[v]) continue;
      const vote = c.votes[v]?.v;
      if (vote === c.mine[v].id) { const s = speed(v); add(v, 100 + s, s ? `Found theirs · +${s} speed` : 'Found theirs', true); correct(v); }
      else {
        add(v, 0, vote ? 'Picked someone else’s' : 'No vote', false);
        const ow = vote && ownerOf(vote);
        if (ow && ow !== v) add(ow, 25, 'Their song fooled someone');
      }
    }
  } else {
    const mult = c.type === 'guilty' ? 2 : 1, o = c.owners[0];
    const elig = ids.filter(v => v !== o), right = elig.filter(v => c.votes[v]?.v === o);
    for (const v of elig) {
      if (right.includes(v)) { const s = speed(v); add(v, (100 + s) * mult, s ? `+${s * mult} speed` : '', true); correct(v); }
      else add(v, 0, c.votes[v] ? '' : 'No vote', false);
    }
    if (right.length === 1 && elig.length >= 2) add(right[0], 50, 'Only one who knew');
    add(o, right.length ? 0 : 75 * mult, right.length ? 'Their song' : 'Ghost bonus', null);
    G.st[o].owned++; G.st[o].seen += elig.length; G.st[o].fooled += elig.length - right.length;
  }
  // how fast each correct guess was (used by the client for achievements)
  for (const v of ids) if (res[v]?.ok && c.votes[v]) res[v].ms = c.votes[v].at - c.voteStart;
  for (const [pid, r] of Object.entries(res)) G.scores[pid] = (G.scores[pid] || 0) + r.pts;
  c.res = res;
}
function endGame(room) {
  const G = room.game; G.phase = 'final'; G.deadline = 0; clearTimeout(room.timer);
  const ps = [...room.players.values()], st = id => G.st[id] || { correct: 0, owned: 0, seen: 0, fooled: 0, times: [] };
  const ratio = id => st(id).seen ? st(id).fooled / st(id).seen : null;
  const order = ps.map(p => p.id).sort((a, b) => (G.scores[b] || 0) - (G.scores[a] || 0));
  const awards = [];
  const det = [...ps].sort((a, b) => st(b.id).correct - st(a.id).correct)[0];
  if (det && st(det.id).correct) awards.push({ pid: det.id, title: 'Best Detective', desc: `${st(det.id).correct} correct guess${st(det.id).correct === 1 ? '' : 'es'}` });
  const owners = ps.filter(p => ratio(p.id) !== null);
  const pred = [...owners].sort((a, b) => ratio(a.id) - ratio(b.id)).find(p => ratio(p.id) < 1);
  if (pred) awards.push({ pid: pred.id, title: 'Open Book', desc: `people guessed their songs ${Math.round((1 - ratio(pred.id)) * 100)}% of the time` });
  const sec = [...owners].sort((a, b) => ratio(b.id) - ratio(a.id)).find(p => ratio(p.id) > 0 && p !== pred);
  if (sec) awards.push({ pid: sec.id, title: 'Secret Listener', desc: `fooled ${Math.round(ratio(sec.id) * 100)}% of guesses` });
  const avg = id => st(id).times.length >= 2 ? st(id).times.reduce((a, b) => a + b, 0) / st(id).times.length : Infinity;
  const fast = [...ps].sort((a, b) => avg(a.id) - avg(b.id))[0];
  if (fast && avg(fast.id) < Infinity) awards.push({ pid: fast.id, title: 'Fastest Ears', desc: `${(avg(fast.id) / 1000).toFixed(1)}s per correct guess` });
  G.final = { order, awards };
  broadcast(room);
}

/* ---------- messages ---------- */
function handle(ws, m) {
  const t = m && m.t;
  if (t === 'hello' || t === 'create' || t === 'join') {
    if (!okId(m.pid) || !okId(m.key)) return send(ws, { t: 'error', msg: 'Bad session. Reload the page.' });
    ws.pid = m.pid; ws.key = m.key;
  }
  if (t === 'hello') {
    const room = rooms.get(str(m.code, 4).toUpperCase()), p = room?.players.get(m.pid);
    if (room && p && p.key === m.key) return attach(ws, room, p);
    return send(ws, { t: 'home' });
  }
  if (t === 'create') {
    const room = makeRoom();
    attach(ws, room, addPlayer(room, m.pid, m.key, m.name, m.avatar));
    return;
  }
  if (t === 'join') {
    const room = rooms.get(str(m.code, 4).toUpperCase());
    if (!room) return send(ws, { t: 'error', msg: 'No room with that code.' });
    const existing = room.players.get(m.pid);
    if (existing) { if (existing.key !== m.key) return send(ws, { t: 'error', msg: 'Bad session. Reload the page.' }); return attach(ws, room, existing); }
    if (room.players.size >= MAX_PLAYERS) return send(ws, { t: 'error', msg: 'That room is full.' });
    return attach(ws, room, addPlayer(room, m.pid, m.key, m.name, m.avatar));
  }

  const ctx = ws.ctx; if (!ctx) return;
  const room = rooms.get(ctx.code); if (!room) return send(ws, { t: 'home' });
  const p = room.players.get(ctx.pid); if (!p || p.ws !== ws) return;
  const isHost = room.hostId === p.id, G = room.game;

  switch (t) {
    case 'profile':
      p.name = str(m.name, 16) || p.name; p.avatar = cleanAvatar(m.avatar); return broadcast(room);
    case 'tracks': {
      const seen = new Set();
      p.tracks = (Array.isArray(m.tracks) ? m.tracks : []).slice(0, 250).map(cleanTrack).filter(x => x && !seen.has(x.id) && seen.add(x.id));
      p.source = ['spotify', 'playlist'].includes(m.source) ? m.source : 'manual';
      return broadcast(room);
    }
    case 'settings': {
      if (!isHost) return;
      const s = room.settings;
      if (['all', 'host'].includes(m.audio)) s.audio = m.audio;   // can change mid-game
      if (G && G.phase !== 'final') return broadcast(room);
      if (['classic', 'impostor'].includes(m.mode)) s.mode = m.mode;
      if (m.itypes && typeof m.itypes === 'object') {
        const nt = Object.fromEntries(ITYPES.map(k => [k, !!m.itypes[k]]));
        if (Object.values(nt).some(Boolean)) s.itypes = nt;
      }
      if ([5, 8, 10, 15, 20].includes(+m.rounds)) s.rounds = +m.rounds;
      if ([10, 15, 20, 30, 45].includes(+m.timer)) s.timer = +m.timer;
      if (m.types && typeof m.types === 'object') {
        const nt = Object.fromEntries(TYPES.map(k => [k, !!m.types[k]]));
        if (Object.values(nt).some(Boolean)) s.types = nt;
      }
      return broadcast(room);
    }
    case 'start': {
      if (!isHost || (G && G.phase !== 'final')) return;
      const err = startGame(room);
      if (err) send(ws, { t: 'error', msg: err });
      return;
    }
    case 'vote': {
      if (!G || G.phase !== 'vote') return;
      const c = G.cur;
      let v = m.v;
      if (c.type === 'shared') {
        v = [...new Set((Array.isArray(v) ? v : []).filter(x => room.players.has(x)))];
        if (!v.length) { delete c.votes[p.id]; return broadcast(room); }
      } else if (c.type === 'lie') { if (!c.items.some(i => i.t.id === v)) return; }
      else if (c.type === 'findyours') { if (!(c.lineups[p.id] || []).some(t => t.id === v)) return; }
      else if (c.type === 'decoy') { if (v !== DECOY && !room.players.has(v)) return; }
      else if (!room.players.has(v)) return;
      c.votes[p.id] = { v, at: Date.now() };
      if (allVoted(room)) return endVote(room);
      return broadcast(room);
    }
    case 'veto': {
      if (!G || G.phase !== 'drop' || G.cur.offerTo !== p.id || G.cur.vetoed || p.vetoes <= 0) return;
      p.vetoes--;
      const nc = makeRound(room);
      if (nc) { nc.vetoed = true; G.cur = nc; }
      else G.cur.vetoed = true;
      send(ws, { t: 'vetoDone', ok: !!nc, vetoes: p.vetoes });
      return broadcast(room);
    }
    case 'next':
      if (isHost && G && G.phase === 'reveal') nextRound(room);
      return;
    case 'endGame':
      if (isHost && G && G.phase !== 'final') endGame(room);
      return;
    case 'lobby':
      if (isHost && G && G.phase === 'final') { clearTimeout(room.timer); room.game = null; broadcast(room); }
      return;
    case 'kick': {
      if (!isHost || m.pid === p.id) return;
      const k = room.players.get(m.pid); if (!k) return;
      if (k.ws) { send(k.ws, { t: 'kicked' }); k.ws.ctx = null; }
      return removePlayer(room, k.id);
    }
    case 'leave':
      ws.ctx = null; send(ws, { t: 'home' });
      return removePlayer(room, p.id);
    case 'react': {
      if (!REACTS.includes(m.e) || Date.now() - p.lastReact < 350) return;
      p.lastReact = Date.now();
      for (const x of room.players.values()) if (x.ws) send(x.ws, { t: 'react', pid: p.id, e: m.e });
      return;
    }
    case 'playlist': {
      if (!SEARCH_OK) return send(ws, { t: 'playlist', error: 'Playlist links are off: the server has no Spotify client secret.' });
      if (Date.now() - (p.lastList || 0) < 800) return send(ws, { t: 'playlist', error: 'One sec, still on the last one. Try again.' });
      p.lastList = Date.now();
      const id = playlistId(m.url);
      if (!id) return send(ws, { t: 'playlist', error: "That doesn't look like a Spotify playlist link. In Spotify, open the playlist, tap Share, then Copy link." });
      spPlaylist(id)
        .then(r => send(ws, r.tracks.length ? { t: 'playlist', ...r } : { t: 'playlist', error: 'That playlist has no songs the game can use.' }))
        .catch(e => send(ws, { t: 'playlist', error:
          e.message === 'not-found' ? "Spotify couldn't find that playlist. Make sure it's public (on its page: ⋯ → Make public)." :
          e.message === 'forbidden' ? "Spotify won't share this playlist with apps. Spotify-made playlists (Wrapped, On Repeat, Daily Mix, Discover Weekly) are blocked: add their songs to a playlist you made, make it public, and paste that link." :
          'Spotify had a problem reading that playlist (' + e.message + '). Try again in a moment.' }));
      return;
    }
    case 'search': {
      const q = str(m.q, 80);
      if (!SEARCH_OK) return send(ws, { t: 'search', q, items: [], error: 'Song search is off: the server has no Spotify client secret.' });
      if (!q || Date.now() - p.lastSearch < 600) return;
      p.lastSearch = Date.now();
      spSearch(q).then(items => send(ws, { t: 'search', q, items })).catch(e => send(ws, { t: 'search', q, items: [], error: e.message }));
      return;
    }
    case 'addBot': {
      if (!isHost || !SEARCH_OK) return;
      if (room.players.size >= MAX_PLAYERS) return send(ws, { t: 'error', msg: 'The room is full.' });
      const used = [...room.players.values()].filter(x => x.bot).map(x => x.name);
      const b = BOTS.find(x => !used.includes(x.name));
      if (!b) return send(ws, { t: 'error', msg: 'All the bots are already here.' });
      const srcs = ['short', 'medium', 'liked', 'recent'];
      Promise.all(b.artists.map(a => spSearch(`artist:"${a}"`, 4, pick(srcs))))
        .then(lists => {
          if (!rooms.has(room.code)) return;
          const seen = new Set();
          const tracks = lists.flat().filter(x => !seen.has(x.id) && seen.add(x.id));
          if (tracks.length < 3) throw new Error('Search came back empty.');
          const bot = addPlayer(room, 'bot' + crypto.randomBytes(6).toString('hex'), '', b.name, randomAvatar(), true);
          bot.tracks = tracks; bot.source = 'bot';
          broadcast(room);
        })
        .catch(e => send(ws, { t: 'error', msg: 'Could not add a bot: ' + e.message }));
      return;
    }
  }
}

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 512 * 1024 });
wss.on('connection', ws => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    try { handle(ws, m); } catch (e) { console.error(e); send(ws, { t: 'error', msg: 'Something went wrong on the server.' }); }
  });
  ws.on('close', () => detach(ws));
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 25000);

server.listen(PORT, () => {
  console.log(`Who Streamed? running on http://127.0.0.1:${PORT}/`);
  if (!CLIENT_ID) console.log('  SPOTIFY_CLIENT_ID is not set: Spotify login is off.');
  if (!SEARCH_OK) console.log('  SPOTIFY_CLIENT_SECRET is not set: hand-picking songs and bots are off.');
});
