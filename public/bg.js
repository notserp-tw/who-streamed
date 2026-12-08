'use strict';
/* Pixel city at night: a low-res canvas scaled up with crisp pixels.
   Skyline is seeded so it looks the same on every load; rain and sign flicker animate
   at ~24fps and stop when the tab is hidden or reduced motion is on. */
(() => {
  const c = document.createElement('canvas');
  c.id = 'city';
  document.body.prepend(c);
  const g = c.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 320, H = 180, sky = null, signs = [], drops = [], last = 0;

  function seeded(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function build() {
    const scale = Math.max(2, Math.round(innerWidth / 300));
    W = Math.ceil(innerWidth / scale); H = Math.ceil(innerHeight / scale);
    c.width = W; c.height = H;
    sky = document.createElement('canvas'); sky.width = W; sky.height = H;
    const s = sky.getContext('2d'), r = seeded(7);
    // stepped sky bands
    const bands = ['#06020e', '#0a0419', '#100624', '#170830', '#1f0a3b', '#2a0c46', '#380f50', '#4a1259', '#5e155f'];
    const horizon = Math.round(H * .72), bh = Math.ceil(horizon / bands.length);
    bands.forEach((col, i) => { s.fillStyle = col; s.fillRect(0, i * bh, W, bh); });
    s.fillStyle = bands[bands.length - 1]; s.fillRect(0, bands.length * bh, W, H);
    // stars
    for (let i = 0; i < W * .25; i++) { s.fillStyle = r() < .2 ? '#7fefff' : '#5b4a8a'; s.fillRect(Math.floor(r() * W), Math.floor(r() * horizon * .6), 1, 1); }
    // big striped sun sinking into the city
    const cx = Math.round(W * .72), cy = Math.round(horizon * .78), R = Math.round(Math.min(W, H) * .2);
    for (let y = -R; y <= R; y++) {
      const half = Math.floor(Math.sqrt(R * R - y * y));
      const gap = y > R * .15 && (Math.floor((y - R * .15) / 3) % 2 === 1);
      if (gap) continue;
      const t = (y + R) / (2 * R);
      s.fillStyle = t < .35 ? '#ffe600' : t < .6 ? '#ff8a1f' : t < .8 ? '#ff4f7a' : '#ff2e88';
      s.fillRect(cx - half, cy + y, half * 2, 1);
    }
    // two layers of buildings
    const layer = (base, minH, maxH, col, winCols, winChance, edge) => {
      let x = -2;
      while (x < W) {
        const w = 8 + Math.floor(r() * 18), h = minH + Math.floor(r() * (maxH - minH));
        const top = base - h;
        s.fillStyle = col; s.fillRect(x, top, w, H - top);
        if (edge) { s.fillStyle = edge; s.fillRect(x, top, w, 1); }
        if (r() < .3) { s.fillStyle = col; s.fillRect(x + Math.floor(w / 2), top - 5, 1, 5); s.fillStyle = '#ff3b3b'; s.fillRect(x + Math.floor(w / 2), top - 6, 1, 1); }
        for (let wy = top + 3; wy < H - 2; wy += 3) for (let wx = x + 2; wx < x + w - 2; wx += 3) {
          if (r() < winChance) { s.fillStyle = winCols[Math.floor(r() * winCols.length)]; s.fillRect(wx, wy, 1, 1); }
        }
        if (edge && r() < .35 && h > 30) signs.push({ x: x + 2 + Math.floor(r() * Math.max(1, w - 4)), y: top + 6 + Math.floor(r() * 10), h: 6 + Math.floor(r() * 10), col: ['#ff2e88', '#00e5ff', '#ffe600', '#9b5cff'][Math.floor(r() * 4)], ph: r() * 10 });
        x += w + Math.floor(r() * 3);
      }
    };
    signs = [];
    layer(horizon + 6, 20, Math.round(H * .45), '#1a0b2e', ['#3b2a6e', '#4b2a5e'], .25, null);
    layer(H, Math.round(H * .18), Math.round(H * .5), '#0b0616', ['#00e5ff', '#ff2e88', '#ffe600', '#6b5ca8', '#6b5ca8', '#6b5ca8'], .12, '#2b1d52');
    // wet street glow at the bottom
    s.fillStyle = 'rgba(255,46,136,.18)'; s.fillRect(0, H - 3, W, 1);
    s.fillStyle = 'rgba(0,229,255,.12)'; s.fillRect(0, H - 1, W, 1);
    drops = Array.from({ length: Math.round(W * H / 260) }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 2 + Math.random() * 2.5, l: 2 + Math.floor(Math.random() * 3) }));
    draw(0);
  }

  function draw(t) {
    g.drawImage(sky, 0, 0);
    for (const sg of signs) {
      const on = still || Math.sin(t / 400 + sg.ph * 7) > -.85 || Math.random() < .3;
      g.fillStyle = on ? sg.col : '#2a1a40';
      g.fillRect(sg.x, sg.y, 2, sg.h);
      if (on) { g.globalAlpha = .25; g.fillRect(sg.x - 1, sg.y - 1, 4, sg.h + 2); g.globalAlpha = 1; }
    }
    g.fillStyle = 'rgba(150,200,255,.38)';
    for (const d of drops) {
      g.fillRect(Math.floor(d.x), Math.floor(d.y), 1, d.l);
      if (!still) { d.y += d.v; d.x -= d.v * .25; if (d.y > H) { d.y = -d.l; d.x = Math.random() * (W + 20); } }
    }
  }
  function loop(t) {
    if (!document.hidden && t - last > 40) { last = t; draw(t); }
    requestAnimationFrame(loop);
  }
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 150); });
  build();
  if (!still) requestAnimationFrame(loop);
})();
