'use strict';
(() => {
const app = document.getElementById('app'), fx = document.getElementById('fx'), net = document.getElementById('net'), toastEl = document.getElementById('toast'), sfxBtn = document.getElementById('sfxBtn');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => CH[b % 62]).join('');
const jget = (st, k, d) => { try { const v = st.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const jset = (st, k, v) => { try { st.setItem(k, JSON.stringify(v)); } catch {} };
const pad2 = n => String(n).padStart(2, '0');

/* ================= Pixel art bits ================= */
const { AVK, PAL, NAMES } = window.PixelAvatar;
const avatarSVG = (a, size) => window.PixelAvatar.svg(a, size);

/* ================= Achievements ================= */
// Each achievement unlocks avatar items. Progress is saved in this browser.
const ACH = [
  { id: 'first', name: 'First Spin', desc: 'Finish your first game.', items: [['hair', 14], ['outfit', 8]] },
  { id: 'detective', name: 'Detective', desc: 'Guess 3 songs right in one game.', items: [['extra', 13], ['outfit', 4]] },
  { id: 'sharp', name: 'Sharp Ears', desc: 'Guess right within 3 seconds.', items: [['extra', 20], ['flair', 2]] },
  { id: 'onfire', name: 'On Fire', desc: 'Guess 3 in a row.', items: [['flair', 6], ['hair', 24]] },
  { id: 'ghost', name: 'Ghost Mode', desc: 'Nobody guesses your song.', items: [['extra', 15], ['face', 12]] },
  { id: 'phantom', name: 'Phantom', desc: 'Go unguessed 3 times in one game.', items: [['flair', 10], ['eyes', 13]] },
  { id: 'openbook', name: 'Open Book', desc: 'Everyone guesses your song.', items: [['eyes', 7], ['extra', 9]] },
  { id: 'perfect', name: 'Perfect Read', desc: 'Find everyone in a Shared Taste round.', items: [['eyes', 11], ['flair', 1]] },
  { id: 'liedetector', name: 'Lie Detector', desc: 'Spot the fake in Two Tracks and a Lie.', items: [['extra', 14], ['face', 11]] },
  { id: 'guilty', name: 'Guilty as Charged', desc: 'Get a Guilty Pleasure round right.', items: [['mouth', 11], ['extra', 11]] },
  { id: 'coverup', name: 'Cover-Up', desc: 'Swap out one of your songs.', items: [['outfit', 17], ['extra', 18]] },
  { id: 'hype', name: 'Hype Machine', desc: 'Send 15 reactions in one game.', items: [['flair', 5], ['hair', 21]] },
  { id: 'digger', name: 'Crate Digger', desc: 'Load 50+ songs from Spotify.', items: [['flair', 13], ['outfit', 16]] },
  { id: 'headliner', name: 'Headliner', desc: 'Win a game with 3 or more players.', items: [['extra', 10], ['bg', 15]] },
  { id: 'champion', name: 'Champion', desc: 'Win 5 games.', items: [['flair', 15], ['hairColor', 15]], goal: s => [s.wins, 5] },
  { id: 'promoter', name: 'Promoter', desc: 'Host a game all the way to the end.', items: [['outfit', 6], ['extra', 17]] },
  { id: 'fullhouse', name: 'Full House', desc: 'Play a game with 6 or more players.', items: [['flair', 4], ['mouth', 10]] },
  { id: 'encounter', name: 'Close Encounter', desc: 'Play a game with a bot.', items: [['skin', 10], ['extra', 16]] },
  { id: 'nightowl', name: 'Night Owl', desc: 'Finish a game between midnight and 5am.', items: [['flair', 12], ['skin', 11]] },
  { id: 'marathon', name: 'Marathon', desc: 'Play 50 rounds.', items: [['outfit', 12], ['hair', 23]], goal: s => [s.rounds, 50] },
  { id: 'regular', name: 'Regular', desc: 'Play 10 games.', items: [['outfit', 11], ['outfit', 15], ['hairColor', 11]], goal: s => [s.games, 10] },
  { id: 'collector', name: 'Collector', desc: 'Unlock 10 other achievements.', items: [['flair', 9], ['flair', 14]], goal: () => [Object.keys(ACHV.got).filter(k => k !== 'collector').length, 10] }
];
const ACHBY = Object.fromEntries(ACH.map(a => [a.id, a]));
const LOCKS = {};
ACH.forEach(a => a.items.forEach(([k, i]) => { LOCKS[k + ':' + i] = a.id; }));
let ACHV = (() => { try { return Object.assign({ got: {}, stats: { games: 0, wins: 0, rounds: 0 }, seen: [] }, JSON.parse(localStorage.getItem('ws.ach') || '{}')); } catch { return { got: {}, stats: { games: 0, wins: 0, rounds: 0 }, seen: [] }; } })();
const saveAch = () => { try { localStorage.setItem('ws.ach', JSON.stringify(ACHV)); } catch {} };
const isLocked = (k, i) => !!LOCKS[k + ':' + i] && !ACHV.got[LOCKS[k + ':' + i]];
const isNew = (k, i) => !!LOCKS[k + ':' + i] && !isLocked(k, i) && !ACHV.seen.includes(k + ':' + i);
const itemName = (k, i) => (NAMES[k] && NAMES[k][i]) || ({ skin: 'Skin tone', hairColor: 'Hair colour', shirt: 'Outfit colour', accent: 'Accent colour' }[k] || k) + (NAMES[k] ? '' : ` ${i + 1}`);
const unlockAvatar = a => { const out = { ...window.PixelAvatar.norm(a) }; for (const k in out) if (isLocked(k, out[k])) out[k] = 0; return out; };
const randomAvatar = () => window.PixelAvatar.random((k, i) => !isLocked(k, i));
const achQueue = [];
let achShowing = false;
function award(id) {
  if (ACHV.got[id] || !ACHBY[id]) return;
  ACHV.got[id] = Date.now(); saveAch();
  if (GAME) GAME.unlocked.push(id);
  achQueue.push(id); showAch();
  if (id !== 'collector' && Object.keys(ACHV.got).filter(k => k !== 'collector').length >= 10) award('collector');
}
function showAch() {
  if (achShowing || !achQueue.length) return;
  achShowing = true;
  const a = ACHBY[achQueue.shift()], el = document.getElementById('ach');
  const [k, i] = a.items[0];
  const preview = { ...(ST ? P(ST.you)?.avatar : null) || PROFILE.avatar, [k]: i };
  el.innerHTML = `${avatarSVG(preview, 64)}<div><div class="label">Achievement unlocked</div><b>${esc(a.name)}</b><span>New: ${a.items.map(([kk, ii]) => esc(itemName(kk, ii))).join(' · ')}</span></div>`;
  el.classList.add('show'); sfx.win();
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => { achShowing = false; showAch(); }, 350); }, 4200);
}
let GAME = null;   // per-game counters for achievements
function trackGame(prev, cur) {
  const me = cur.you;
  // a new game starts on the first broadcast of round 1's intro
  if (cur.phase === 'drop' && cur.round === 1 && !(prev?.phase === 'drop' && prev?.round === 1 && prev?.code === cur.code))
    GAME = { code: cur.code, lastRound: 0, correct: 0, streak: 0, ghosts: 0, reacts: 0, unlocked: [], done: false };
  if (!GAME || GAME.code !== cur.code) return;
  if (cur.players.some(p => p.bot) && cur.phase !== 'lobby') award('encounter');
  if (cur.phase === 'reveal' && GAME.lastRound !== cur.round && cur.cur?.res) {
    GAME.lastRound = cur.round;
    const c = cur.cur, r = c.res[me];
    ACHV.stats.rounds++; saveAch();
    if (ACHV.stats.rounds >= 50) award('marathon');
    if (r?.ok === true) {
      GAME.correct++; GAME.streak++;
      if (r.ms != null && r.ms <= 3000) award('sharp');
      if (c.type === 'shared' && r.notes.includes('Found everyone')) award('perfect');
      if (c.type === 'lie') award('liedetector');
      if (c.type === 'guilty') award('guilty');
      if (GAME.correct >= 3) award('detective');
      if (GAME.streak >= 3) award('onfire');
    } else if (r?.ok === false) GAME.streak = 0;
    const mine = (c.type !== 'shared' && c.type !== 'lie' && c.owners.includes(me)) || (c.type === 'lie' && c.subject === me);
    if (mine && r) {
      if (r.notes.includes('Ghost bonus') || r.notes.includes('Fooled everyone')) { GAME.ghosts++; award('ghost'); if (GAME.ghosts >= 3) award('phantom'); }
      const others = cur.players.filter(p => p.id !== me && c.res[p.id]);
      if (c.type !== 'lie' && others.length >= 2 && others.every(p => c.res[p.id].ok === true)) award('openbook');
    }
  }
  if (cur.phase === 'final' && !GAME.done && cur.final) {
    GAME.done = true;
    ACHV.stats.games++;
    const won = cur.final.order[0] === me && cur.players.length >= 3;
    if (won) ACHV.stats.wins++;
    saveAch();
    award('first');
    if (ACHV.stats.games >= 10) award('regular');
    if (won) award('headliner');
    if (ACHV.stats.wins >= 5) award('champion');
    if (cur.hostId === me) award('promoter');
    if (cur.players.length >= 6) award('fullhouse');
    if (new Date().getHours() < 5) award('nightowl');
  }
}
function gridSVG(rows, colors, cls, scale = 1) {
  let s = '';
  rows.forEach((r, y) => { let x = 0; while (x < r.length) { const ch = r[x]; let w = 1; while (r[x + w] === ch) w++; if (colors[ch]) s += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${colors[ch]}"/>`; x += w; } });
  return `<svg class="${cls}" viewBox="0 0 ${rows[0].length} ${rows.length}" width="${rows[0].length * scale}" height="${rows.length * scale}" shape-rendering="crispEdges" aria-hidden="true">${s}</svg>`;
}
const crownSVG = gridSVG([
  'k...k...k',
  'ky.kyk.yk',
  'kyykyykyk',
  'kyyyyyyyk',
  'kypyycypk',
  'kdddddddk',
  'kkkkkkkkk'
], { k: '#0b0614', y: '#ffe600', d: '#b8a300', p: '#ff2e88', c: '#00e5ff' }, 'crown', 4);
const REC = (() => {
  const px = (x, y) => {
    const dx = x + .5 - 16, dy = y + .5 - 16, d = Math.hypot(dx, dy);
    if (d > 15.5) return null;
    if (d > 14.4 || d < 1.4) return '#05020b';
    if (d < 5.5) return dx > 0 && Math.abs(dy) < 1.3 ? '#ffe600' : '#ff2e88';
    if (d < 6.4) return '#05020b';
    if (dx > 1 && dy < -1 && d > 8 && d < 13 && dx < -dy * 1.7) return '#5a4a8a';
    return Math.floor(d) % 3 === 0 ? '#2b2142' : '#16101f';
  };
  let s = '';
  for (let y = 0; y < 32; y++) { let x = 0; while (x < 32) { const c = px(x, y); let w = 1; while (x + w < 32 && px(x + w, y) === c) w++; if (c) s += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${c}"/>`; x += w; } }
  return `<svg class="rec loop" viewBox="0 0 32 32" shape-rendering="crispEdges" aria-hidden="true">${s}</svg>`;
})();
const eq = (n = 18) => `<div class="eq loop" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i style="--d:${(i * 7) % 11}"></i>`).join('')}</div>`;

/* album art, downsampled onto tiny canvases and scaled up with crisp pixels */
const imgCache = new Map();
function placeholder(cv) {
  const g = cv.getContext('2d'), n = cv.width, seed = [...(cv.dataset.seed || 'x')].reduce((a, c) => a + c.charCodeAt(0), 0);
  const pals = [['#ff2e88', '#7b3fe4'], ['#00b8d4', '#2a1650'], ['#e6c700', '#ff5a1f'], ['#00c97b', '#123d5c'], ['#9b5cff', '#5c1240']];
  const [a, b] = pals[seed % pals.length];
  for (let y = 0; y < n; y++) { g.fillStyle = y < n * (.35 + (seed % 5) * .07) ? b : a; g.fillRect(0, y, n, 1); if (y % 2) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, y, n, 1); } }
  const note = ['..xxxx', '..x..x', '..x..x', '..x..x', 'xxx.xx', 'xxx.xx'], u = Math.max(1, Math.floor(n / 10)), ox = Math.floor(n / 2 - 3 * u), oy = Math.floor(n / 2 - 3 * u);
  g.fillStyle = '#ffffff';
  note.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === 'x') g.fillRect(ox + x * u, oy + y * u, u, u); }));
}
function paintPix() {
  app.querySelectorAll('canvas.pix:not([data-done])').forEach(cv => {
    const src = cv.dataset.src;
    if (!src) { placeholder(cv); cv.dataset.done = '1'; return; }
    let im = imgCache.get(src);
    if (!im) { im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = src; imgCache.set(src, im); }
    if (im.complete && im.naturalWidth) { const g = cv.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, cv.width, cv.height); cv.dataset.done = '1'; }
    else { placeholder(cv); im.addEventListener('load', paintPix, { once: true }); }
  });
}
const art = (t, n = 16) => `<canvas class="pix" width="${n}" height="${n}" data-src="${esc(t?.art || '')}" data-seed="${esc(t?.id || '')}"></canvas>`;
const trow = (t, extra = '') => `${art(t, 16)}<div class="tx"><b>${esc(t.name)}</b><span>${esc(t.artists)}</span></div>${extra}`;
const embed = (t, h = 152) => `<div class="embed"><iframe src="https://open.spotify.com/embed/track/${encodeURIComponent(t.id)}?theme=0" height="${h}" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="Play ${esc(t.name)}"></iframe></div>`;

/* ================= 8-bit sound ================= */
const SFX = { on: jget(localStorage, 'ws.sfx', true), ctx: null };
function beep(f, dur = .08, type = 'square', vol = .045, when = 0) {
  if (!SFX.on) return;
  try {
    SFX.ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const c = SFX.ctx; if (c.state === 'suspended') c.resume();
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + when;
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .02);
  } catch {}
}
const sfx = {
  click: () => beep(740, .04, 'square', .03),
  vote: () => { beep(880, .05); beep(1320, .08, 'square', .04, .05); },
  tick: () => beep(440, .05, 'square', .035),
  drop: () => [196, 262, 330, 392, 523].forEach((f, i) => beep(f, .1, 'sawtooth', .03, i * .06)),
  go: () => { beep(523, .06); beep(784, .1, 'square', .045, .07); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => beep(f, .12, 'square', .04, i * .07)),
  lose: () => { beep(220, .16, 'sawtooth', .04); beep(165, .22, 'sawtooth', .04, .14); },
  reveal: () => [392, 494, 587].forEach((f, i) => beep(f, .12, 'triangle', .05, i * .08)),
  join: () => { beep(988, .06, 'triangle', .05); beep(1319, .08, 'triangle', .05, .06); },
  fanfare: () => [523, 523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => beep(f, .14, 'square', .04, i * .11))
};
const paintSfx = () => { sfxBtn.textContent = SFX.on ? 'SFX ON' : 'SFX OFF'; sfxBtn.setAttribute('aria-pressed', SFX.on); };
paintSfx();
const musicBtn = document.getElementById('musicBtn');
const paintMusic = () => { musicBtn.textContent = MUSIC.on ? 'MUSIC ON' : 'MUSIC OFF'; musicBtn.setAttribute('aria-pressed', MUSIC.on); };
musicBtn.addEventListener('click', () => {
  MUSIC.on = !MUSIC.on; jset(localStorage, 'ws.music', MUSIC.on); paintMusic();
  try { if (!MUSIC.on) MUSIC.ctrl?.pause(); else if (ST?.phase === 'vote') MUSIC.ctrl?.resume(); } catch {}
});
sfxBtn.addEventListener('click', () => { SFX.on = !SFX.on; jset(localStorage, 'ws.sfx', SFX.on); paintSfx(); sfx.click(); });

/* ================= Music (Spotify embed controller) ================= */
const MUSIC = { on: jget(localStorage, 'ws.music', true), api: null, ctrl: null, pending: null, started: false };
window.onSpotifyIframeApiReady = api => { MUSIC.api = api; if (MUSIC.pending) { const a = MUSIC.pending; MUSIC.pending = null; mountPlayer(...a); } };
(() => { const sc = document.createElement('script'); sc.src = 'https://open.spotify.com/embed/iframe-api/v1'; sc.async = true; document.head.appendChild(sc); })();
const autoPlayHere = () => MUSIC.on && (ST?.settings?.audio !== 'host' || isHost());
function mountPlayer(slotId, uri, auto, h = 152) {
  const slot = document.getElementById(slotId); if (!slot) return;
  MUSIC.ctrl = null; MUSIC.started = false;
  if (!MUSIC.api) {   // API not loaded (blocked or slow): plain embed, tap to play
    slot.innerHTML = `<iframe src="https://open.spotify.com/embed/track/${encodeURIComponent(uri.split(':').pop())}?theme=0" height="${h}" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" title="Spotify player"></iframe>`;
    MUSIC.pending = [slotId, uri, auto, h]; return;
  }
  const el = document.createElement('div'); slot.innerHTML = ''; slot.appendChild(el);
  MUSIC.api.createController(el, { uri, width: '100%', height: h }, ctrl => {
    MUSIC.ctrl = ctrl;
    ctrl.addListener('playback_update', e => { if (e?.data && !e.data.isPaused && e.data.position > 0) { MUSIC.started = true; tapPlay(false); } });
    ctrl.addListener('ready', () => {
      if (!auto) return;
      try { ctrl.play(); } catch {}
      setTimeout(() => { if (!MUSIC.started && MUSIC.ctrl === ctrl) tapPlay(true); }, 2500);
    });
  });
}
function tapPlay(show) { const b = app.querySelector('.tapplay'); if (b) b.hidden = !show; }
function playUri(uri) { if (!MUSIC.ctrl) return; try { (MUSIC.ctrl.loadEntity || MUSIC.ctrl.loadUri).call(MUSIC.ctrl, uri); setTimeout(() => { try { MUSIC.ctrl.play(); } catch {} }, 350); } catch {} }
const playerSlot = (tracks, note = '') => {
  const tabs = tracks.length > 1 ? `<div class="ptabs" role="group" aria-label="Pick a track to hear">${tracks.map((t, i) => `<button class="ptab" data-act="ptab" data-uri="spotify:track:${esc(t.id)}" aria-pressed="${i === 0}">${String.fromCharCode(65 + i)}</button>`).join('')}</div>` : '';
  return `${tabs}<div class="embed"><div id="player"></div><button class="tapplay btn y" data-act="tapplay" hidden>▶ Tap to play</button></div>${note}`;
};

/* ================= State ================= */
const EDITOR = {
  face: ['Face', [['skin', 'Skin', 'sw'], ['eyes', 'Eyes', 'av'], ['mouth', 'Mouth', 'av'], ['face', 'Details', 'av']]],
  hair: ['Hair', [['hair', 'Style', 'av'], ['hairColor', 'Colour', 'sw']]],
  fit: ['Outfit', [['outfit', 'Style', 'av'], ['shirt', 'Main colour', 'sw'], ['accent', 'Accent colour', 'sw']]],
  gear: ['Gear', [['extra', 'Headwear & accessories', 'av']]],
  vibe: ['Vibe', [['flair', 'Effects', 'av'], ['bg', 'Backdrop', 'av']]]
};
let ID = jget(sessionStorage, 'ws.id', null) || { pid: rid(12), key: rid(24), code: '' };
const saveId = () => jset(sessionStorage, 'ws.id', ID); saveId();
let PROFILE = jget(localStorage, 'ws.profile', null) || { name: '', avatar: randomAvatar() };
PROFILE.avatar = unlockAvatar(PROFILE.avatar);
const saveProfile = () => jset(localStorage, 'ws.profile', PROFILE);
let MY = jget(sessionStorage, 'ws.my', { tracks: [], hidden: [] });
const saveMy = () => jset(sessionStorage, 'ws.my', MY);
let CFG = { clientId: '', search: false };
let ST = null, offset = 0, ws = null, wsOK = false, retry = 0, booted = false;
const UI = { editor: null, sheet: null, veto: null, busy: '', key: '', sid: '', lastSec: 0, joinCode: (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) };
if (UI.joinCode) history.replaceState(null, '', '/');

const TYPES = {
  who: ['Who Streamed It?', () => 'Whose song is this?'],
  repeat: ['On Repeat', () => "It's in somebody's top 10 this month."],
  guilty: ['Guilty Pleasure', () => "It doesn't match the rest of its owner's taste. Double points."],
  shared: ['Shared Taste', c => `${c.ownersCount} of you have this one. Find them all.`],
  lie: ['Two Tracks and a Lie', c => `Two of these are ${pname(c.subject)}'s. One isn't. Find the fake.`],
  decoy: ['Real or Decoy?', () => "Someone's song, or a decoy nobody owns? Claim it, name the owner, or call decoy."],
  mole: ['Impostor', () => 'One of you is faking it. Find whose song it really is.'],
  findyours: ['Find Yours', () => 'One of these is from your history. Find it fast.']
};
const CLASSIC = ['who', 'repeat', 'guilty', 'shared', 'lie'], IMPOSTOR = ['decoy', 'mole', 'findyours'];
const DECOY = '__decoy';
const REACTS = ['LOL', 'OMG', 'FIRE', 'RIP', 'GG', 'SUS'];
const P = id => ST?.players.find(p => p.id === id);
const pname = id => P(id)?.name || 'Someone';
const pav = (id, sz) => avatarSVG(P(id)?.avatar, sz);
const isHost = () => ST && ST.hostId === ST.you;
const left = () => ST?.deadline ? Math.max(0, ST.deadline - (Date.now() + offset)) : 0;

/* ================= Network ================= */
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => { wsOK = true; retry = 0; send({ t: 'hello', pid: ID.pid, key: ID.key, code: ID.code }); render(); };
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } onMsg(m); };
  ws.onclose = () => { wsOK = false; render(); setTimeout(connect, Math.min(5000, 400 * 2 ** retry++)); };
}
const send = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
window.__send = send; window.__state = () => ST; window.__ach = () => ACHV;
function sounds(prev, cur) {
  if (!prev) return;
  if (prev.phase !== cur.phase) {
    if (cur.phase === 'drop') sfx.drop();
    else if (cur.phase === 'vote') sfx.go();
    else if (cur.phase === 'reveal') { const r = cur.cur?.res?.[cur.you]; r?.ok === true ? sfx.win() : r?.ok === false ? sfx.lose() : sfx.reveal(); }
    else if (cur.phase === 'final') sfx.fanfare();
  } else if (cur.phase === 'lobby' && cur.players.length > prev.players.length) sfx.join();
}
function onMsg(m) {
  switch (m.t) {
    case 'state': {
      offset = m.now - Date.now();
      const prev = ST; ST = m; booted = true;
      ID.code = m.code; saveId();
      if (UI.veto && (ST.phase !== 'drop' || ST.round !== UI.veto.round)) UI.veto = null;
      if (prev?.phase !== ST.phase || prev?.round !== ST.round) window.scrollTo(0, 0);
      sounds(prev, ST);
      trackGame(prev, ST);
      render(); break;
    }
    case 'home': ST = null; booted = true; ID.code = ''; saveId(); render(); break;
    case 'error': toast(m.msg); break;
    case 'vetoOffer': UI.veto = m; render(); break;
    case 'vetoDone': UI.veto = null; if (m.ok) award('coverup'); toast(m.ok ? 'Swapped. Nobody saw a thing.' : 'No other song to swap in, so it stays.'); render(); break;
    case 'playlist':
      if (UI.sheet?.mode !== 'playlist') break;
      UI.sheet.loading = false;
      if (m.error) { UI.sheet.error = m.error; }
      else { MY = { tracks: m.tracks, hidden: [], source: 'playlist', list: m.name, owner: m.owner }; saveMy(); UI.sheet = { mode: 'review' }; }
      UI.key = ''; render(); break;
    case 'search': if (UI.sheet?.mode === 'pick') { UI.sheet.results = m.items || []; UI.sheet.loading = false; if (m.error) toast(m.error); render(); } break;
    case 'react': floatReact(m.pid, m.e); break;
    case 'kicked': ST = null; ID.code = ''; saveId(); toast('The host removed you from the room.'); render(); break;
    case 'replaced': ws.onclose = null; ws.close(); wsOK = false; toast('This game is open in another tab.'); render(); break;
  }
}

/* ================= Spotify (PKCE, in each player's browser) ================= */
const SCOPES = 'user-top-read user-read-recently-played user-library-read';
const REDIRECT = location.origin + '/';
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function spotifyLogin() {
  if (!CFG.clientId) return toast('The server has no Spotify Client ID set.');
  if (!window.crypto?.subtle) return toast('Spotify login needs https, or http://127.0.0.1 when testing locally.');
  const verifier = rid(64), state = rid(16);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  jset(sessionStorage, 'ws.pkce', { verifier, state });
  location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: CFG.clientId, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES, code_challenge_method: 'S256', code_challenge: challenge, state, show_dialog: 'true' });
}
async function api(path, token) {
  const r = await fetch('https://api.spotify.com/v1' + path, { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) { let msg = ''; try { const j = await r.json(); msg = j.error?.message || ''; } catch {} const e = new Error(`${r.status} ${msg || r.statusText}`); e.status = r.status; throw e; }
  return r.json();
}
const toTrack = (t, src, rank) => (t && t.id) ? { id: t.id, name: t.name, artists: (t.artists || []).map(a => a.name).join(', '), a0: (t.artists || [])[0]?.name || '', art: (t.album?.images?.[1] || t.album?.images?.[0])?.url || '', src: [src], rank: { [src]: rank } } : null;
function merge(list) {
  const m = new Map();
  for (const t of list) { if (!t) continue; const e = m.get(t.id); if (e) { for (const s of t.src) if (!e.src.includes(s)) e.src.push(s); for (const k in t.rank) if (!(k in e.rank)) e.rank[k] = t.rank[k]; } else m.set(t.id, t); }
  return [...m.values()];
}
async function handleCallback() {
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return;
  history.replaceState(null, '', '/');
  if (q.get('error')) return toast('Spotify login was cancelled.');
  const pk = jget(sessionStorage, 'ws.pkce', {}); sessionStorage.removeItem('ws.pkce');
  if (!pk.verifier || pk.state !== q.get('state')) return toast("That login didn't match this tab. Try again.");
  UI.busy = 'Pulling your listening history'; UI.key = ''; render();
  try {
    const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: REDIRECT, client_id: CFG.clientId, code_verifier: pk.verifier }) });
    const tok = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('Token error: ' + (tok.error_description || tok.error || r.status));
    await api('/me', tok.access_token);
    const calls = [
      ['/me/top/tracks?time_range=short_term&limit=30', 'short', j => j.items],
      ['/me/top/tracks?time_range=medium_term&limit=30', 'medium', j => j.items],
      ['/me/top/tracks?time_range=long_term&limit=30', 'long', j => j.items],
      ['/me/player/recently-played?limit=50', 'recent', j => j.items.map(i => i.track)],
      ['/me/tracks?limit=50', 'liked', j => j.items.map(i => i.track)]
    ];
    const res = await Promise.allSettled(calls.map(c => api(c[0], tok.access_token)));
    const all = [];
    res.forEach((x, i) => { if (x.status === 'fulfilled') (calls[i][2](x.value) || []).forEach((t, k) => all.push(toTrack(t, calls[i][1], k))); });
    const tracks = merge(all);
    if (!tracks.length) throw new Error('Logged in, but Spotify sent back no songs.');
    MY = { tracks, hidden: [], source: 'spotify' }; saveMy();
    UI.sheet = { mode: 'review' };
  } catch (e) {
    toast((e.status === 403 ? "Spotify refused this account. The host has to add your Spotify email in the app's User Management (5 max). " : '') + e.message);
  }
  UI.busy = ''; UI.key = ''; render();
}

/* ================= Views ================= */
const reactBar = () => `<div class="reacts">${REACTS.map(e => `<button data-act="react" data-e="${e}">${e}</button>`).join('')}</div>`;

function vHome() {
  return `<div class="home">
    <header class="logo"><h1 class="glitch flicker loop" data-text="WHO&#10;STREAMED?">WHO<br>STREAMED?</h1><span class="sub">A NEON LISTENING PARTY</span></header>
    ${eq(22)}
    <p class="tag">One track drops. Everyone guesses whose Spotify it came from.</p>
    <div class="stack">
      <section class="card c me">
        <button class="avbtn" data-act="editor" aria-label="Customize your avatar">${avatarSVG(PROFILE.avatar, 112)}<span class="edit">EDIT</span></button>
        <div class="grow"><label>Handle<input id="nameIn" maxlength="16" autocomplete="nickname" placeholder="What do people call you?" value="${esc(PROFILE.name)}"></label>
          <button class="btn sm" style="margin-top:12px" data-act="trophies">Trophies ${Object.keys(ACHV.got).length}/${ACH.length}</button></div>
      </section>
      <section class="card">
        <button class="btn p big wide glow-p" data-act="create">Create a room</button>
        <div class="or">or join a room</div>
        <form class="row" data-form="join"><input id="codeIn" class="codein grow" maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(UI.joinCode)}" aria-label="Room code"><button class="btn c big">Join</button></form>
      </section>
      <section class="card y"><ol class="how">
        <li><b>1</b><span>Everyone joins on their own phone and connects Spotify or picks a few songs.</span></li>
        <li><b>2</b><span>Each round drops one song from somebody's history. Vote for whose it is before the timer runs out.</span></li>
        <li><b>3</b><span>Points for right guesses and fast ones. Points to the owner if nobody figures them out.</span></li>
      </ol></section>
    </div></div>`;
}

const lockSVG = gridSVG(['.kkk.', 'k...k', 'k...k', 'kkkkk', 'kyyyk', 'kykyk', 'kkkkk'], { k: '#0b0614', y: '#ffe600' }, 'lock', 3);
const trophySVG = gridSVG(['kkkkkkkkk', 'kyyyyyyyk', 'yky.yyyky', 'yky.yyyky', '.kyyyyyk.', '..kyyyk..', '...kyk...', '..kkkkk..', '.kyyyyyk.', '.kkkkkkk.'], { k: '#0b0614', y: '#ffe600', '.': null }, 'trophy', 4);
function vEditor() {
  const d = UI.editor, [, sections] = EDITOR[d.tab];
  const tabNew = t => EDITOR[t][1].some(([k]) => Array.from({ length: AVK[k] }, (_, i) => i).some(i => isNew(k, i)));
  const tabs = Object.entries(EDITOR).map(([t, [label]]) => `<button class="tab" data-act="edTab" data-t="${t}" aria-pressed="${d.tab === t}">${label}${tabNew(t) ? '<i class="dot"></i>' : ''}</button>`).join('');
  const sec = ([k, label, kind]) => `<h4>${label}</h4><div class="opts ${kind === 'sw' ? 'swatches' : 'thumbs'}" role="group" aria-label="${label}">${Array.from({ length: AVK[k] }, (_, i) => {
    const locked = isLocked(k, i), nm = itemName(k, i);
    const inner = kind === 'sw' ? `<span class="sw" style="background:${PAL[k][i]}"></span>` : avatarSVG({ ...d.avatar, [k]: i }, 60);
    if (locked) return `<button class="opt locked" data-act="edLocked" data-id="${LOCKS[k + ':' + i]}" aria-label="${esc(nm)}, locked">${inner}${lockSVG}</button>`;
    return `<button class="opt" data-act="edSet" data-k="${k}" data-v="${i}" aria-pressed="${d.avatar[k] === i}" aria-label="${esc(nm)}" title="${esc(nm)}">${inner}${isNew(k, i) ? '<span class="new">NEW</span>' : ''}</button>`;
  }).join('')}</div>`;
  const nLocked = Object.keys(LOCKS).filter(key => { const [k, i] = key.split(':'); return isLocked(k, +i); }).length;
  return `<div class="modal" data-act="edClose" data-self="1"><div class="sheet" role="dialog" aria-label="Customize avatar">
    <div class="ed-top">${avatarSVG(d.avatar, 120)}<div class="grow"><h2 class="nc">Your look</h2>
      <label style="margin-top:10px">Handle<input id="edName" maxlength="16" value="${esc(d.name)}" placeholder="Your name"></label>
      <div class="row" style="margin-top:10px"><button class="btn sm" data-act="edRandom">Shuffle</button><button class="btn sm" data-act="trophies">${trophySVG.replace('width="36" height="40"', 'width="14" height="16"')} ${Object.keys(ACHV.got).length}/${ACH.length}</button></div></div></div>
    <div class="tabs" role="tablist">${tabs}</div>
    ${sections.map(sec).join('')}
    ${nLocked ? `<p class="mut" style="margin-top:12px">${nLocked} items still locked. Tap one to see how to unlock it.</p>` : ''}
    <div class="row end" style="margin-top:16px"><button class="btn" data-act="edClose">Cancel</button><button class="btn p" data-act="edSave">Save look</button></div>
  </div></div>`;
}
function vTrophies() {
  const got = Object.keys(ACHV.got).length;
  const rows = ACH.map(a => {
    const has = !!ACHV.got[a.id];
    const prog = !has && a.goal ? (() => { const [n, m] = a.goal(ACHV.stats); return `<div class="prog"><i style="width:${Math.min(100, n / m * 100).toFixed(0)}%"></i></div><span class="mut">${Math.min(n, m)}/${m}</span>`; })() : '';
    const prev = { ...((ST ? P(ST.you)?.avatar : null) || PROFILE.avatar), [a.items[0][0]]: a.items[0][1] };
    return `<div class="tro ${has ? 'got' : ''}">${avatarSVG(prev, 52)}<div class="grow"><b>${esc(a.name)}</b><span>${esc(a.desc)}</span>
      <span class="unl">${has ? 'Unlocked' : 'Unlocks'}: ${a.items.map(([k, i]) => esc(itemName(k, i))).join(' · ')}</span>${prog}</div>${has ? '<span class="chip g">✓</span>' : lockSVG}</div>`;
  }).join('');
  return `<div class="modal" data-act="trClose" data-self="1"><div class="sheet" role="dialog" aria-label="Achievements">
    <div class="row"><div class="grow"><h2 class="ny">Trophies</h2><p class="mut">${got} of ${ACH.length} unlocked. Saved on this device.</p></div>${trophySVG}</div>
    <div class="trolist">${rows}</div>
    <div class="row end" style="margin-top:14px"><button class="btn p" data-act="trClose">Close</button></div>
  </div></div>`;
}

function vLobby() {
  const host = isHost(), me = ST.mine, s = ST.settings;
  const ready = ST.players.filter(p => p.songs >= 3).length;
  const tiles = ST.players.map(p => {
    const mine = p.id === ST.you;
    const status = !p.connected ? '<span class="chip d">offline</span>' : p.bot ? `<span class="chip">bot · ${p.songs}</span>` : p.songs ? `<span class="chip g">${p.songs} songs</span>` : '<span class="chip d">no songs</span>';
    return `<div class="ptile ${mine ? 'me' : ''} ${p.connected ? '' : 'off'}">
      ${p.id === ST.hostId ? crownSVG : ''}${avatarSVG(p.avatar, 78)}<div class="nm">${esc(p.name)}</div>${status}
      ${mine ? `<button class="btn sm ed" data-act="editor" aria-label="Edit your avatar">Edit</button>` : host ? `<button class="x" data-act="kick" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">X</button>` : ''}
    </div>`;
  }).join('');
  const spBtn = CFG.clientId ? `<button class="btn ${me.count ? '' : 'p'}" data-act="spotify">${me.count && me.source === 'spotify' ? 'Reconnect Spotify' : 'Connect Spotify'}</button>` : '';
  const listBtn = ST.search ? `<button class="btn ${me.count || CFG.clientId ? '' : 'p'}" data-act="playlist">Use a playlist</button>` : '';
  const pickBtn = ST.search ? `<button class="btn" data-act="pick">${me.count ? 'Pick songs instead' : 'No Spotify? Pick songs'}</button>` : '';
  let music;
  if (me.count) {
    music = `<div class="musicbox">${REC}<div><h3 class="ny">${me.count} tracks loaded</h3><p class="mut">${me.source === 'spotify' ? 'From your Spotify history.' : me.source === 'playlist' ? `From your playlist${MY.list ? ' “' + esc(MY.list) + '”' : ''}.` : 'Picked by hand.'} Only you can see the list.</p></div></div>
      ${(MY.tracks.length || spBtn || listBtn || pickBtn) ? `<div class="row" style="margin-top:14px">${MY.tracks.length ? `<button class="btn c" data-act="review">Review my songs</button>` : ''}${spBtn}${listBtn}${pickBtn}</div>` : ''}`;
  } else {
    music = `<h3>Load your crate</h3><p class="mut">Your songs stay on your phone until one comes up in a round. You can hide any of them first.</p>
      <div class="row" style="margin-top:12px">${spBtn}${listBtn}${pickBtn}</div>
      ${CFG.clientId ? `<p class="mut" style="margin-top:10px">Spotify login only works for accounts the host added to the app's allowlist (5 max). Anyone can use a public playlist or pick songs instead.</p>` : ''}
      ${!CFG.clientId && !ST.search ? `<p class="mut">This server has no Spotify keys set up yet, so there's no way to add songs.</p>` : ''}`;
  }
  const imp = s.mode === 'impostor', tset = imp ? s.itypes : s.types;
  const typeChips = (imp ? IMPOSTOR : CLASSIC).map(k => `<button class="tchip" data-act="type" data-k="${k}" aria-pressed="${!!tset[k]}" ${host ? '' : 'disabled'}>${TYPES[k][0]}</button>`).join('');
  const modeChips = [['classic', 'Classic', 'Guess whose song it is.'], ['impostor', 'Impostor', 'Decoys, a secret faker, and finding your own songs.']].map(([k, l, d]) => `<button class="mchip" data-act="mode" data-k="${k}" aria-pressed="${s.mode === k}" ${host ? '' : 'disabled'}><b>${l}</b><span>${d}</span></button>`).join('');
  const impNotes = imp ? [
    tset.decoy && !ST.search ? 'Real or Decoy? needs the server\'s Spotify secret to find decoys; without it, every song is real.' : '',
    tset.mole && ST.players.length < 3 ? 'Impostor rounds need 3+ players.' : ''].filter(Boolean) : [];
  const sel = (name, opts, val, unit) => host
    ? `<select data-change="${name}">${opts.map(o => `<option value="${o}" ${o === val ? 'selected' : ''}>${o}${unit}</option>`).join('')}</select>`
    : `<div class="bigval">${val}${unit}</div>`;
  return `<header class="bar">
      <div class="roomcode"><div><div class="label">Room code</div><b>${esc(ST.code)}</b></div></div>
      <div class="row"><button class="btn c" data-act="invite">Copy invite link</button><button class="btn sm" data-act="trophies">Trophies ${Object.keys(ACHV.got).length}/${ACH.length}</button><button class="btn sm" data-act="leave">Leave</button></div>
    </header>
    <div class="cols">
      <section class="card c"><div class="row"><h3 class="grow">Players</h3><span class="chip">${ST.players.length}/12</span></div>
        <div class="ptiles">${tiles}</div>
        ${host && ST.search ? `<button class="btn sm" style="margin-top:16px" data-act="addBot">+ Add a bot</button>` : ''}
      </section>
      <div class="stack">
        <section class="card">${music}</section>
        <section class="card y"><h3>Game settings</h3>
          <div class="settings-grid"><label>Rounds${sel('rounds', [5, 8, 10, 15, 20], s.rounds, '')}</label><label>Time to vote${sel('timer', [10, 15, 20, 30, 45], s.timer, 's')}</label></div>
          <h4>Mode</h4><div class="modechips">${modeChips}</div>
          <h4>${imp ? 'Impostor rounds' : 'Round types'}</h4><div class="typechips">${typeChips}</div>${impNotes.map(n => `<p class="mut" style="margin-top:6px">${n}</p>`).join('')}
          <h4>Music plays on</h4>${host ? `<select data-change="audio"><option value="all" ${s.audio !== 'host' ? 'selected' : ''}>Everyone's device</option><option value="host" ${s.audio === 'host' ? 'selected' : ''}>Host's device only (same room)</option></select>` : `<div class="bigval" style="font-size:26px">${s.audio === 'host' ? "Host's device" : "Everyone's device"}</div>`}
          <div style="margin-top:20px">${host
            ? `<button class="btn p big wide glow-p" data-act="start" ${ready >= 2 ? '' : 'disabled'}>Drop the first track</button>${ready < 2 ? `<p class="mut center" style="margin-top:8px">Need at least 2 players with 3+ songs (${ready} so far).</p>` : ''}`
            : `<p class="center nc" style="font-family:var(--ui);font-size:13px">Waiting for ${esc(pname(ST.hostId))} to start</p>`}</div>
        </section>
      </div>
    </div>`;
}

function vSheet() {
  const sh = UI.sheet;
  if (sh.mode === 'playlist') {
    return `<div class="modal"><div class="sheet" role="dialog" aria-label="Use a playlist">
      <h2 class="nc">Use a playlist</h2>
      <p class="mut">Paste a link to a public playlist you made: your favourites, your top songs, whatever you actually listen to. You'll get to hide songs before anyone sees them.</p>
      <form class="row" data-form="playlist" style="margin-top:12px"><input id="listIn" class="grow" placeholder="https://open.spotify.com/playlist/…" value="${esc(sh.url)}" autocomplete="off" spellcheck="false"><button class="btn c" ${sh.loading ? 'disabled' : ''}>${sh.loading ? 'Loading…' : 'Load'}</button></form>
      ${sh.error ? `<div class="hint" style="border-left-color:var(--red)">${esc(sh.error)}</div>` : ''}
      <h4>How to get the link</h4>
      <ol class="mut" style="margin:0;padding-left:20px">
        <li>In Spotify, open one of your playlists.</li>
        <li>Make sure it's public: tap ⋯ and choose <b>Make public</b> if you see it.</li>
        <li>Tap ⋯ → <b>Share</b> → <b>Copy link</b>, then paste it here.</li>
      </ol>
      <p class="mut" style="margin-top:10px">Playlists Spotify makes for you (Wrapped, On Repeat, Daily Mix, Discover Weekly) can't be read by apps. To use one, select its songs, add them to a new playlist of your own, make that public, and share it.</p>
      <div class="row end" style="margin-top:14px"><button class="btn" data-act="sheetClose">Cancel</button></div>
    </div></div>`;
  }
  if (sh.mode === 'review') {
    const vis = MY.tracks.filter(t => !MY.hidden.includes(t.id)).length;
    const rows = MY.tracks.map(t => { const off = MY.hidden.includes(t.id); return `<div class="trow ${off ? 'off' : ''}">${trow(t, `<button class="btn sm" data-act="hide" data-id="${esc(t.id)}">${off ? 'Show' : 'Hide'}</button>`)}</div>`; }).join('');
    return `<div class="modal"><div class="sheet" role="dialog" aria-label="Your songs">
      <h2 class="nc">Your crate</h2>${MY.source === 'playlist' && MY.list ? `<p class="ny" style="font-weight:700">From “${esc(MY.list)}”${MY.owner ? ' by ' + esc(MY.owner) : ''}</p>` : ''}<p class="mut">Only you can see this. Hide anything you'd rather keep to yourself; hidden songs never leave your phone.</p>
      <div class="trows">${rows}</div>
      <div class="row end"><button class="btn" data-act="sheetClose">Cancel</button><button class="btn p" data-act="sendReview" ${vis >= 3 ? '' : 'disabled'}>Load ${vis} songs</button></div>
    </div></div>`;
  }
  const res = sh.results.map((t, i) => `<div class="trow">${trow(t, `<button class="btn sm" data-act="pAdd" data-i="${i}" ${sh.picks.some(x => x.id === t.id) || sh.picks.length >= 10 ? 'disabled' : ''}>Add</button>`)}</div>`).join('');
  const picks = sh.picks.map((t, i) => `<div class="trow">${trow(t, `<button class="btn sm" data-act="pDel" data-i="${i}" aria-label="Remove">X</button>`)}</div>`).join('');
  return `<div class="modal"><div class="sheet" role="dialog" aria-label="Pick songs">
    <h2 class="nc">Pick your songs</h2><p class="mut">Choose 3 to 10 songs that are really yours. The more honest, the harder you are to catch.</p>
    <form class="row" data-form="search" style="margin-top:12px"><input id="searchIn" class="grow" placeholder="Search a song or artist" value="${esc(sh.q)}"><button class="btn c">${sh.loading ? '...' : 'Search'}</button></form>
    ${res ? `<div class="trows" style="max-height:34vh">${res}</div>` : ''}
    <h4>Your picks (${sh.picks.length}/10)</h4>${picks || '<p class="mut">Nothing yet.</p>'}
    <div class="row end" style="margin-top:14px"><button class="btn" data-act="sheetClose">Cancel</button><button class="btn p" data-act="sendPicks" ${sh.picks.length >= 3 ? '' : 'disabled'}>Load ${sh.picks.length} songs</button></div>
  </div></div>`;
}

const gbar = (extra = '') => `<div class="gbar"><span class="chip p">Track ${pad2(ST.round)}/${pad2(ST.total)} · ${TYPES[ST.cur.type][0]}</span>${extra}</div>`;

function vDrop() {
  const c = ST.cur, v = UI.veto, label = TYPES[c.type][0];
  return `<div class="vhs loop" aria-hidden="true"><span class="tl">▶ PLAY</span><span class="tr flicker">● REC</span><span class="bl">TRACK ${pad2(ST.round)}/${pad2(ST.total)}</span><span class="br">SP 0:00:0<span data-count></span></span><div class="band"></div></div>
    <div class="drop"><div>
      <div class="roundcard"><span class="chip y">Up next</span>
        <h1 class="glitch loop" data-text="${esc(label)}">${esc(label)}</h1>
        <p>${esc(TYPES[c.type][1](c))}</p>
        <div class="count" data-count></div></div>
      ${v ? `<div class="card veto"><h3 class="np">Psst. This one's yours.</h3><div class="trow">${trow(v.track)}</div>
        <p class="mut">Want it gone? Nobody else will know it came up.</p>
        <div class="row"><button class="btn p" data-act="veto">Swap it out (${v.vetoes} left)</button><button class="btn" data-act="keep">Keep it</button></div></div>` : ''}
    </div></div>`;
}

const strip = () => {
  const who = ST.cur.voters ? ST.players.filter(p => ST.cur.voters.includes(p.id)) : ST.players.filter(p => p.connected);
  return `<div class="strip">${who.map(p => `<span class="sv" data-pid="${esc(p.id)}" title="${esc(p.name)}">${avatarSVG(p.avatar, 36)}<span class="ck">✓</span></span>`).join('')}</div>`;
};
function vPrep() {
  return `<div class="drop"><div class="roundcard"><span class="chip y">Impostor mode</span><h1 class="glitch loop" data-text="Mixing in decoys">Mixing in decoys</h1><p>Finding songs that sound like you, but aren't.</p><div class="busyrec">${REC}</div></div></div>`;
}
const deck = t => `<div class="deck"><div class="plate"><div class="art">${art(t, 32)}</div>${REC}<div class="arm"></div><div class="leds loop"><i></i><i></i><i></i></div></div></div>`;
function vVote() {
  const c = ST.cur, here = autoPlayHere();
  const listenNote = ST.settings.audio === 'host' && !isHost() ? `<p class="mut" style="margin-top:8px">Music is playing on ${esc(pname(ST.hostId))}'s device. Tap play here if you want it on yours too.</p>` : '';
  let song, opts, q = TYPES[c.type][1](c), tip = '';
  const playerTiles = (extra = '') => `<div class="vgrid">${ST.players.map(p => `<button class="vtile" data-act="vote" data-v="${esc(p.id)}">${avatarSVG(p.avatar, 66)}<span class="nm">${esc(p.name)}${p.id === ST.you ? ' (you)' : ''}</span></button>`).join('')}${extra}</div>`;
  const songCard = (t, top = '') => `<section class="card c songcard">${top}${deck(t)}${eq(16)}<h2>${esc(t.name)}</h2><p class="by">${esc(t.artists)}</p>${playerSlot([t], listenNote)}</section>`;
  if (c.type === 'lie') {
    song = `<section class="card c"><div class="row" style="justify-content:center">${pav(c.subject, 64)}<h2>${esc(pname(c.subject))}</h2></div>
      <div class="hint">${esc(q)}</div>${c.items.map((t, i) => `<div class="trow"><span class="letter">${String.fromCharCode(65 + i)}</span>${trow(t)}</div>`).join('')}${playerSlot(c.items, listenNote)}</section>`;
    opts = c.items.map(t => `<button class="trk" data-act="vote" data-v="${esc(t.id)}"><div class="trow">${trow(t)}</div></button>`).join('');
    q = 'Which one is the fake?';
  } else if (c.type === 'findyours') {
    const mine = c.items || [];
    song = `<section class="card c"><div class="hint">${esc(q)}</div>${mine.length ? mine.map((t, i) => `<div class="trow"><span class="letter">${String.fromCharCode(65 + i)}</span>${trow(t)}</div>`).join('') + playerSlot(mine, listenNote) : '<p class="mut">You have no songs loaded, so you are watching this round.</p>'}</section>`;
    opts = mine.map(t => `<button class="trk" data-act="vote" data-v="${esc(t.id)}"><div class="trow">${trow(t)}</div></button>`).join('');
    q = 'Which one is yours?'; tip = 'Everyone has a different lineup. Wrong picks give 25 points to whoever the song belongs to.';
  } else if (c.type === 'decoy') {
    song = songCard(c.track);
    opts = playerTiles(`<button class="vtile decoytile" data-act="vote" data-v="${DECOY}"><span class="qmark">?</span><span class="nm">Decoy</span></button>`);
    q = 'Whose is it?'; tip = 'Yours? Claim it for 100. Claim a decoy and you lose 50. Call a decoy right for 100.';
  } else if (c.type === 'mole') {
    const role = { owner: ['owner', "It's your song. Stay hidden: act like everyone else. You score 50 for each player who misses you."], impostor: ['imp', "You're the impostor. It's NOT your song, but act like it is. You score 75 for each player who votes for you."], detective: ['det', 'One player is faking it. Find whose song this really is.'] }[c.role || 'detective'];
    song = songCard(c.track, `<div class="role ${role[0]}"><b>${role[0] === 'imp' ? 'Impostor' : role[0] === 'owner' ? 'Owner' : 'Detective'}</b>${esc(role[1])}</div>`);
    opts = playerTiles(); q = 'Whose song is it really?';
    tip = c.role === 'detective' ? 'Talk it out. The owner is hiding and the impostor is lying.' : 'Vote too, so nobody can tell from who has voted.';
  } else {
    song = songCard(c.track);
    opts = playerTiles();
    tip = c.type === 'shared' ? "Tap everyone you think has it. If you have it too, picking yourself doesn't count." : "If it's yours, vote anyway to keep your cover. You can change your vote until time runs out.";
  }
  return `${gbar(`<span class="chip" data-votecount></span>`)}<div class="timer"><i data-bar></i></div>
    <div class="vote-layout">${song}
      <section class="card"><h3>${esc(q)}</h3>${strip()}${opts}${tip ? `<p class="mut" style="margin-top:12px">${tip}</p>` : ''}</section>
    </div>`;
}
function patchVote() {
  const c = ST.cur, voted = new Set(c.voted || []), mv = c.myVote;
  app.querySelectorAll('.sv[data-pid]').forEach(el => el.classList.toggle('hasvoted', voted.has(el.dataset.pid)));
  app.querySelectorAll('[data-act=vote]').forEach(el => el.classList.toggle('sel', Array.isArray(mv) ? mv.includes(el.dataset.v) : mv === el.dataset.v));
  const vc = app.querySelector('[data-votecount]');
  if (vc) vc.textContent = `${voted.size}/${c.voters ? c.voters.length : ST.players.filter(p => p.connected).length} voted`;
}

function vReveal() {
  const c = ST.cur;
  let hero;
  const ownerBlock = o => `<div class="owner">${pav(o, 120)}<span class="nm">${esc(pname(o))}</span><span class="mut">${esc(c.lines[o] || '')}</span></div>`;
  if (c.type === 'lie') {
    const f = c.items.find(t => t.id === c.fake), o = c.owners[0];
    hero = `<div class="label">The fake was</div><div class="trow" style="max-width:420px;margin:6px auto 0;text-align:left">${trow(f)}</div>
      <div class="owners"><div class="owner">${pav(o, 112)}<span class="nm">${esc(pname(o))}'s</span><span class="mut">${esc(c.lines[o] || '')}</span></div></div>`;
  } else if (c.type === 'findyours') {
    hero = `<div class="label">Everyone's real songs</div><div class="mineList">${Object.entries(c.mine || {}).map(([pid, t]) => { const r = c.res?.[pid]; return `<div class="vrow">${pav(pid, 40)}<div class="who"><b>${esc(pname(pid))} ${r?.ok ? '<span class="ok">✓</span>' : '<span class="bad">✗</span>'}</b><span>${esc(t.name)} · ${esc(t.artists)}</span></div></div>`; }).join('')}</div>`;
  } else if (c.type === 'decoy' && c.decoy) {
    hero = `<div class="label">Signal traced · it was</div><div class="owners"><div class="owner"><span class="qbig">?</span><span class="nm np">A decoy</span><span class="mut">Nobody's song${c.fan ? `. It's by an artist ${esc(pname(c.fan))} listens to.` : '.'}</span></div></div>
      <div class="trow" style="max-width:420px;margin:10px auto 0;text-align:left">${trow(c.track)}</div>`;
  } else {
    hero = `<div class="label">Signal traced · ${c.owners.length > 1 ? 'it belonged to' : 'it was'}</div>
      <div class="owners">${c.owners.map(ownerBlock).join('')}</div>
      ${c.type === 'mole' ? `<div class="impline">${pav(c.mole, 44)}<span><b class="np">${esc(pname(c.mole))}</b> was the impostor</span></div>` : ''}
      <div class="trow" style="max-width:420px;margin:10px auto 0;text-align:left">${trow(c.track)}</div>`;
  }
  const target = v => {
    if (v == null) return '<span class="mut">no vote</span>';
    if (v === DECOY) return '<span class="chip p">Decoy</span>';
    if (Array.isArray(v)) return v.map(x => pav(x, 30)).join('');
    if (c.type === 'lie') { const t = c.items.find(i => i.id === v); return `<span class="mut">${esc(t?.name || '?')}</span>`; }
    if (c.type === 'findyours') return `<span class="mut">${esc(c.names?.[v] || '?')}</span>`;
    return pav(v, 30);
  };
  const rows = ST.players.filter(p => c.res?.[p.id] || c.votes[p.id] != null).map(p => {
    const r = c.res?.[p.id] || { pts: 0, notes: [], ok: null };
    const mark = r.ok === true ? '<span class="ok">✓</span>' : r.ok === false ? '<span class="bad">✗</span>' : '';
    return `<div class="vrow">${avatarSVG(p.avatar, 42)}<div class="who"><b>${esc(p.name)} ${mark}</b><span>${esc(r.notes.join(' · '))}</span></div><div class="row" style="gap:4px">${target(c.votes[p.id])}</div><div class="pts ${r.pts > 0 ? 'ok' : r.pts < 0 ? 'bad' : ''}">${r.pts < 0 ? '' : '+'}${r.pts}</div></div>`;
  }).join('');
  return `${gbar(`<span class="chip">Next in <span data-count></span>s</span>`)}
    <div class="vote-layout">
      <section class="card y reveal-hero">${hero}</section>
      <div class="stack">
        <section class="card"><h3>Who guessed what</h3>${rows}</section>
        <section class="card c"><h3>Scores</h3>${scoreboard()}</section>
        ${isHost() ? `<button class="btn p big wide glow-p" data-act="next">${ST.round >= ST.total ? 'Final results' : 'Next track'}</button>` : ''}
      </div>
    </div>${reactBar()}${isHost() ? `<p class="center" style="margin-top:18px"><button class="btn sm" data-act="endGame">End game early</button></p>` : ''}`;
}
function scoreboard() {
  const sc = ST.scores || {};
  const order = [...ST.players].sort((a, b) => (sc[b.id] || 0) - (sc[a.id] || 0));
  const max = Math.max(1, ...order.map(p => sc[p.id] || 0));
  return order.map((p, i) => `<div class="sbrow"><span class="rk">${i + 1}</span>${avatarSVG(p.avatar, 40)}<div><b>${esc(p.name)}</b><div class="bar2"><i style="width:${((sc[p.id] || 0) / max * 100).toFixed(1)}%"></i></div></div><span class="pts">${sc[p.id] || 0}</span></div>`).join('');
}
function vFinal() {
  const f = ST.final, sc = ST.scores || {};
  const pod = [f.order[1], f.order[0], f.order[2]].map((id, i) => id ? `<div class="pod p${[2, 1, 3][i]} ${i === 1 ? 'loop' : ''}">${pav(id, [84, 108, 76][i])}<span class="nm">${esc(pname(id))}</span><span class="chip">${sc[id] || 0}</span><div class="blk">${[2, 1, 3][i]}</div></div>` : '').join('');
  const rest = f.order.slice(3).map((id, i) => `<div class="sbrow"><span class="rk">${i + 4}</span>${pav(id, 40)}<b>${esc(pname(id))}</b><span class="pts">${sc[id] || 0}</span></div>`).join('');
  return `<div class="center"><span class="chip y">Final results</span></div>
    <h1 class="winner glitch loop" data-text="${esc(pname(f.order[0]))} wins">${esc(pname(f.order[0]))} wins</h1>
    <div class="podium">${pod}</div>
    <div class="stack" style="max-width:640px;margin:0 auto">
      ${rest ? `<section class="card">${rest}</section>` : ''}
      ${GAME?.unlocked?.length ? `<section class="card y"><h3 class="ny">Unlocked this game</h3>${GAME.unlocked.map(id => { const a = ACHBY[id]; return `<div class="award">${avatarSVG({ ...((P(ST.you)?.avatar) || PROFILE.avatar), [a.items[0][0]]: a.items[0][1] }, 52)}<div><b>${esc(a.name)}</b><span>New: ${a.items.map(([k, i]) => esc(itemName(k, i))).join(' · ')}</span></div></div>`; }).join('')}<button class="btn sm" style="margin-top:12px" data-act="editor">Try them on</button></section>` : ''}
      ${f.awards.length ? `<section class="card c"><h3>Awards</h3>${f.awards.map(a => `<div class="award">${pav(a.pid, 52)}<div><b>${esc(a.title)}</b><span>${esc(pname(a.pid))}, ${esc(a.desc)}</span></div></div>`).join('')}</section>` : ''}
      ${isHost() ? `<div class="row"><button class="btn p big grow glow-p" data-act="start">Play again</button><button class="btn big grow" data-act="lobby">Back to lobby</button></div>` : `<p class="center nc" style="font-family:var(--ui);font-size:13px">Waiting for ${esc(pname(ST.hostId))} to pick what's next</p>`}
    </div>${reactBar()}`;
}

/* ================= Render ================= */
function screenKey() {
  if (!ST) return 'home' + (UI.editor ? ':ed' : '') + (UI.trophies ? ':tr' : '');
  if (ST.phase === 'vote') return `vote:${ST.round}:${ST.players.map(p => p.id + (p.connected ? 1 : 0)).join(',')}`;
  return 'x' + Math.random();
}
function render() {
  net.hidden = wsOK || !booted;
  if (!booted) return;
  const key = screenKey();
  if (key === UI.key && key.startsWith('vote:')) { patchVote(); return; }
  if (key === UI.key && key.startsWith('home')) return;
  UI.key = key;
  const a = document.activeElement, keep = a && a.id && app.contains(a) ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null;
  const scrolls = [...app.querySelectorAll('.sheet,.trows,.opts')].map(el => [el.className, el.scrollTop, el.scrollLeft]);
  const sid = `${ST ? ST.phase : 'home'}:${ST?.round || 0}:${UI.editor ? 'e' + UI.editor.tab : ''}:${UI.trophies ? 't' : ''}:${UI.sheet?.mode || ''}:${UI.busy ? 'b' : ''}:${UI.veto ? 'v' : ''}`;
  app.classList.toggle('calm', sid === UI.sid);
  UI.sid = sid;
  let html;
  if (!ST) html = vHome();
  else html = ({ lobby: vLobby, prep: vPrep, drop: vDrop, vote: vVote, reveal: vReveal, final: vFinal })[ST.phase]();
  if (UI.editor) html += vEditor();
  if (UI.trophies) html += vTrophies();
  if (UI.sheet && ST && ST.phase === 'lobby') html += vSheet();
  if (UI.busy) html += `<div class="busy"><div>${REC}${esc(UI.busy)}</div></div>`;
  app.innerHTML = html;
  if (ST?.phase === 'vote') patchVote();
  const els = [...app.querySelectorAll('.sheet,.trows,.opts')];
  scrolls.forEach(([cls, top, lft], i) => { const el = els[i]; if (el && el.className === cls) { el.scrollTop = top; el.scrollLeft = lft; } });
  if (keep) { const el = document.getElementById(keep.id); if (el) { el.focus(); try { el.setSelectionRange(keep.s, keep.e); } catch {} } }
  paintPix();
  tick();
  if (ST?.phase === 'vote') {   // start the song last, so a player error can't stop the screen from drawing
    const c = ST.cur, first = c.track || (c.items || [])[0];
    if (first) { try { mountPlayer('player', 'spotify:track:' + first.id, autoPlayHere()); } catch (e) { console.warn('player', e); } }
  }
}
function tick() {
  if (!ST || !ST.deadline) return;
  const ms = left(), sec = Math.ceil(ms / 1000);
  app.querySelectorAll('[data-count]').forEach(el => { el.textContent = sec; });
  const bar = app.querySelector('[data-bar]');
  if (bar && ST.phase === 'vote') { bar.style.width = (ms / (ST.settings.timer * 1000) * 100).toFixed(1) + '%'; bar.parentElement.classList.toggle('low', ms < 5000); }
  if ((ST.phase === 'vote' || ST.phase === 'drop') && sec !== UI.lastSec && sec > 0 && sec <= 3) sfx.tick();
  UI.lastSec = sec;
}
setInterval(tick, 120);
let toastT;
function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 3600); }
function floatReact(pid, e) {
  const p = P(pid); if (!p || !REACTS.includes(e)) return;
  const el = document.createElement('div');
  el.className = 'fl';
  el.style.left = (6 + Math.random() * 80) + '%';
  el.innerHTML = avatarSVG(p.avatar, 36) + `<span>${esc(e)}</span>`;
  fx.appendChild(el);
  setTimeout(() => el.remove(), 2700);
}

/* ================= Actions ================= */
function needName() {
  const n = (document.getElementById('nameIn')?.value || PROFILE.name).trim();
  if (!n) { toast('Pick a handle first.'); document.getElementById('nameIn')?.focus(); return null; }
  PROFILE.name = n; saveProfile(); return n;
}
const act = {
  editor: () => { const me = ST ? P(ST.you) : null; UI.trophies = false; UI.editor = { tab: 'face', avatar: unlockAvatar(me?.avatar || PROFILE.avatar), name: me?.name || document.getElementById('nameIn')?.value || PROFILE.name }; },
  edTab: el => { UI.editor.tab = el.dataset.t; },
  edSet: el => { UI.editor.avatar[el.dataset.k] = +el.dataset.v; },
  edLocked: el => { const a = ACHBY[el.dataset.id]; toast(`Locked. ${a.name}: ${a.desc}`); return 'skip'; },
  edRandom: () => { UI.editor.avatar = randomAvatar(); },
  edClose: (el, e) => { if (el.dataset.self && e.target !== el) return 'skip'; markSeen(); UI.editor = null; },
  trophies: () => { UI.trophies = true; },
  trClose: (el, e) => { if (el.dataset.self && e.target !== el) return 'skip'; UI.trophies = false; },
  edSave: () => {
    markSeen();
    PROFILE.avatar = unlockAvatar(UI.editor.avatar); if (UI.editor.name.trim()) PROFILE.name = UI.editor.name.trim(); saveProfile();
    if (ST) send({ t: 'profile', name: PROFILE.name, avatar: PROFILE.avatar });
    UI.editor = null;
  },
  create: () => { const n = needName(); if (n) send({ t: 'create', pid: ID.pid, key: ID.key, name: n, avatar: PROFILE.avatar }); return 'skip'; },
  invite: async () => { const url = `${location.origin}/?room=${ST.code}`; try { await navigator.clipboard.writeText(url); toast('Invite link copied.'); } catch { toast(url); } return 'skip'; },
  leave: () => { send({ t: 'leave' }); return 'skip'; },
  kick: el => { send({ t: 'kick', pid: el.dataset.id }); return 'skip'; },
  addBot: () => { send({ t: 'addBot' }); toast('Adding a bot…'); return 'skip'; },
  spotify: () => { spotifyLogin(); return 'skip'; },
  playlist: () => { UI.sheet = { mode: 'playlist', url: '', loading: false, error: '' }; },
  pick: () => { UI.sheet = { mode: 'pick', q: '', results: [], picks: [], loading: false }; },
  review: () => { UI.sheet = { mode: 'review' }; },
  sheetClose: () => { UI.sheet = null; },
  hide: el => { const id = el.dataset.id; MY.hidden = MY.hidden.includes(id) ? MY.hidden.filter(x => x !== id) : [...MY.hidden, id]; saveMy(); },
  sendReview: () => { const list = MY.tracks.filter(t => !MY.hidden.includes(t.id)); const src = MY.source === 'playlist' ? 'playlist' : 'spotify'; send({ t: 'tracks', source: src, tracks: list }); if (src === 'spotify' && list.length >= 50) award('digger'); UI.sheet = null; toast("Crate loaded. You're in."); },
  pAdd: el => { const t = UI.sheet.results[+el.dataset.i]; if (t && UI.sheet.picks.length < 10) UI.sheet.picks.push(t); },
  pDel: el => { UI.sheet.picks.splice(+el.dataset.i, 1); },
  sendPicks: () => { send({ t: 'tracks', source: 'manual', tracks: UI.sheet.picks }); MY = { tracks: [], hidden: [] }; saveMy(); UI.sheet = null; toast("Crate loaded. You're in."); },
  type: el => {
    const key = ST.settings.mode === 'impostor' ? 'itypes' : 'types', cur = ST.settings[key];
    const next = { ...cur, [el.dataset.k]: !cur[el.dataset.k] };
    if (!Object.values(next).some(Boolean)) { toast('Keep at least one round type.'); return 'skip'; }
    send({ t: 'settings', [key]: next }); return 'skip';
  },
  mode: el => { send({ t: 'settings', mode: el.dataset.k }); return 'skip'; },
  ptab: el => { app.querySelectorAll('.ptab').forEach(b => b.setAttribute('aria-pressed', b === el)); playUri(el.dataset.uri); return 'skip'; },
  tapplay: () => { try { MUSIC.ctrl?.resume ? MUSIC.ctrl.resume() : MUSIC.ctrl?.play(); } catch {} tapPlay(false); return 'skip'; },
  start: () => { send({ t: 'start' }); return 'skip'; },
  veto: () => { send({ t: 'veto' }); return 'skip'; },
  keep: () => { UI.veto = null; },
  vote: el => {
    const c = ST.cur, v = el.dataset.v;
    if (c.type === 'shared') { const cur = Array.isArray(c.myVote) ? c.myVote : []; c.myVote = cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v]; send({ t: 'vote', v: c.myVote }); }
    else { c.myVote = v; send({ t: 'vote', v }); }
    sfx.vote(); patchVote(); return 'skip';
  },
  next: () => { send({ t: 'next' }); return 'skip'; },
  endGame: el => { if (el.dataset.armed) { send({ t: 'endGame' }); return 'skip'; } el.dataset.armed = '1'; el.textContent = 'Tap again to end'; return 'skip'; },
  lobby: () => { send({ t: 'lobby' }); return 'skip'; },
  react: el => { send({ t: 'react', e: el.dataset.e }); if (GAME && ++GAME.reacts >= 15) award('hype'); return 'skip'; }
};
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled || !app.contains(el)) return;
  if (el.dataset.act !== 'vote') sfx.click();
  const r = await act[el.dataset.act]?.(el, e);
  if (r !== 'skip') { UI.key = ''; render(); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target.dataset.form;
  if (f === 'join') {
    const code = (document.getElementById('codeIn').value || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (code.length !== 4) return toast('Room codes are 4 letters.');
    const n = needName(); if (!n) return;
    send({ t: 'join', code, pid: ID.pid, key: ID.key, name: n, avatar: PROFILE.avatar });
  }
  if (f === 'playlist') {
    const url = document.getElementById('listIn').value.trim(); if (!url) return;
    const req = UI.sheet.req = (UI.sheet.req || 0) + 1;
    UI.sheet.url = url; UI.sheet.loading = true; UI.sheet.error = ''; send({ t: 'playlist', url }); UI.key = ''; render();
    setTimeout(() => { if (UI.sheet?.mode === 'playlist' && UI.sheet.loading && UI.sheet.req === req) { UI.sheet.loading = false; UI.sheet.error = 'No answer from the server. Try again.'; UI.key = ''; render(); } }, 15000);
  }
  if (f === 'search') {
    const q = document.getElementById('searchIn').value.trim(); if (!q) return;
    UI.sheet.q = q; UI.sheet.loading = true; send({ t: 'search', q }); UI.key = ''; render();
  }
});
document.addEventListener('input', e => {
  const id = e.target.id;
  if (id === 'nameIn') { PROFILE.name = e.target.value; saveProfile(); }
  if (id === 'edName' && UI.editor) UI.editor.name = e.target.value;
  if (id === 'codeIn') { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); UI.joinCode = e.target.value; }
  if (id === 'searchIn' && UI.sheet) UI.sheet.q = e.target.value;
  if (id === 'listIn' && UI.sheet) UI.sheet.url = e.target.value;
});
document.addEventListener('change', e => {
  const k = e.target.dataset.change;
  if (k === 'rounds' || k === 'timer') send({ t: 'settings', [k]: +e.target.value });
  if (k === 'audio') send({ t: 'settings', audio: e.target.value });
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && (UI.editor || UI.trophies)) { if (UI.editor) markSeen(); UI.editor = null; UI.trophies = false; UI.key = ''; render(); } });
function markSeen() { ACHV.seen = Object.keys(LOCKS).filter(key => { const [k, i] = key.split(':'); return !isLocked(k, +i); }); saveAch(); }

/* ================= Boot ================= */
(async () => {
  paintMusic();
  connect();
  try { CFG = await (await fetch('/config')).json(); } catch {}
  UI.key = ''; render();
  handleCallback();
})();
})();
