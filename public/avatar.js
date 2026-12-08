'use strict';
/* Pixel avatar engine: 24x24 sprites with automatic outline, patterned backdrops and animated flair.
   Options are only ever appended, so the indices of older options never change and saved looks keep working.
   Slot sizes must match AVK in server.js. */
(() => {
  const AVK = { skin: 12, hair: 25, hairColor: 16, eyes: 14, mouth: 13, face: 14, extra: 25, outfit: 18, shirt: 16, accent: 16, flair: 19, bg: 16 };
  const PAL = {
    skin: ['#ffd9c0', '#f2b994', '#d9966b', '#b8764d', '#8f5634', '#6b3d22', '#4a2a17', '#a8e6ff', '#b9b4c9', '#f9e0cf', '#8ee38a', '#c6a2ff'],
    hairColor: ['#231a33', '#6b3a26', '#e8c15a', '#f2f0ff', '#ff2e88', '#00e5ff', '#9b5cff', '#7dff4f', '#ff3b3b', '#ff8a1f', '#2b5cff', '#c9d1e3', '#ff9ad5', '#3dffd2', '#5a1fb0', '#ffd34d'],
    shirt: ['#231a33', '#ff2e88', '#00e5ff', '#9b5cff', '#ffe600', '#00ff9c', '#e8e3ff', '#ff5a1f', '#3a3f5c', '#7a1e48', '#f4f4f8', '#111018', '#ff9a3c', '#2b5cff', '#8b5a2b', '#5b6b2f'],
    accent: ['#ff2e88', '#00e5ff', '#ffe600', '#00ff9c', '#9b5cff', '#ff5a1f', '#ffffff', '#231a33', '#ff3b3b', '#3dffd2', '#2b5cff', '#ffd34d', '#c0c7d6', '#ff9ad5', '#7dff4f', '#b8764d'],
    bg: ['#ff2e88', '#00b8d4', '#7b3fe4', '#e6c700', '#00c97b', '#ff5a1f', '#2a1650', '#123d5c', '#5c1240', '#15102b', '#15102b', '#1a0b2e', '#ff4f7a', '#06020e', '#2e2147', '#ffd34d']
  };
  const NAMES = {
    hair: ['Bald', 'Buzz', 'Short', 'Swoop', 'Spiky', 'Long', 'Bun', 'Mohawk', 'Twin tails', 'Afro', 'Bob', 'Side shave', 'Ponytail', 'Locs', 'Pompadour', 'Shaggy', 'Hime cut', 'Braids', 'Curtain bangs', 'Slick back', 'Space buns', 'Liberty spikes', 'Mullet', 'Cyber locs', 'Flame hair'],
    eyes: ['Side-eye', 'Happy', 'Wide', 'Sleepy', 'Wink', 'Neon', 'Angry', 'Heart eyes', 'X eyes', 'Star eyes', 'Scanner', 'Sparkle eyes', 'Tired', 'Red glow'],
    mouth: ['Smile', 'Grin', 'Flat', 'Oh', 'Tongue', 'Smirk', 'Fangs', 'Frown', 'Shocked', 'Whistle', 'Cat mouth', 'Gold tooth', 'Bleh'],
    face: ['None', 'Freckles', 'Blush', 'Mustache', 'Beard', 'Goatee', 'Stubble', 'Scar', 'Face paint', 'Nose ring', 'Star tattoo', 'Circuit lines', 'Eyepatch', 'Bandage'],
    extra: ['None', 'Headphones', 'Visor', 'Shades', 'Cap', 'Hood', 'Bandana', 'Implant', 'Beanie', 'Cat-ear headphones', 'Crown', 'Horns', 'Headband', 'Round glasses', 'VR goggles', 'Gas mask', 'Antenna', 'Top hat', 'Star shades', 'Bucket hat', 'DJ headset', 'Bow', 'Earbuds', 'Ski goggles', 'Hachimaki'],
    outfit: ['Tee', 'Hoodie', 'Open jacket', 'Leather jacket', 'Trench coat', 'Turtleneck', 'Suit', 'Tank top', 'Track jacket', 'Varsity jacket', 'Kimono', 'Armor', 'LED jacket', 'Overalls', 'Puffer', 'Mech suit', 'Flannel', 'Scarf'],
    flair: ['None', 'Sparkles', 'Music notes', 'Halo', 'Hearts', 'Lightning', 'Flames', 'Pink neon', 'Cyan neon', 'Rainbow outline', 'Glitch', 'Rain', 'Starlight', 'Vinyl', 'Code rain', 'Gold aura', 'Sakura', 'Snow', 'Confetti'],
    bg: ['Pink', 'Cyan', 'Violet', 'Yellow', 'Green', 'Orange', 'Indigo', 'Navy', 'Wine', 'Night', 'Synth grid', 'Skyline', 'Sunset', 'Starfield', 'Checker', 'Gold']
  };
  const OUT = '#0b0614', W = '#ffffff', N = 24;
  const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const shade = (h, f) => '#' + hex(h).map(x => Math.max(0, Math.min(255, Math.round(f < 0 ? x * (1 + f) : x + (255 - x) * f)))).map(v => v.toString(16).padStart(2, '0')).join('');
  const rgba = (h, a) => `rgba(${hex(h).join(',')},${a})`;
  const rnd = n => Math.floor(Math.random() * n);
  const random = (ok = () => true) => Object.fromEntries(Object.entries(AVK).map(([k, n]) => {
    const pool = Array.from({ length: n }, (_, i) => i).filter(i => ok(k, i));
    // keep random looks tidy: half the time no face detail, mostly no flair
    if (k === 'face' && Math.random() < .5) return [k, 0];
    if (k === 'flair' && Math.random() < .6) return [k, 0];
    return [k, pool.length ? pool[rnd(pool.length)] : 0];
  }));
  const norm = a => Object.fromEntries(Object.entries(AVK).map(([k, n]) => { const v = Math.floor(+((a || {})[k])); return [k, v >= 0 && v < n ? v : 0]; }));
  const BODY = [[18, 7, 16], [19, 5, 18], [20, 4, 19], [21, 4, 19], [22, 4, 19], [23, 4, 19]];
  const inBody = (x, y) => BODY.some(([yy, a, b]) => yy === y && x >= a && x <= b);
  const hash = (x, y, s = 1) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  function build(a) {
    const g = Array.from({ length: N }, () => Array(N).fill(null));
    const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < N) g[y][x] = c; };
    const rect = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(i, j, c); };
    const rows = (spec, c) => { for (const [y, x0, x1] of spec) for (let i = x0; i <= x1; i++) put(i, y, typeof c === 'function' ? c(i, y) : c); };
    const sk = PAL.skin[a.skin], skD = shade(sk, -.2), skL = shade(sk, .35), skDD = shade(sk, -.35);
    const hc = PAL.hairColor[a.hairColor], hcD = shade(hc, -.32), hcL = shade(hc, .35);
    const sh = PAL.shirt[a.shirt], shD = shade(sh, -.32), shL = shade(sh, .3);
    const ac = PAL.accent[a.accent], acD = shade(ac, -.3), acL = shade(ac, .35);
    const backFx = [], frontFx = [];   // {cells:[[x,y,c]], anim}

    /* ---- behind the head ---- */
    if (a.flair === 3) { rows([[0, 9, 14]], '#ffe600'); put(8, 1, '#ffe600'); put(15, 1, '#ffe600'); rows([[0, 10, 12]], '#fff59a'); }
    switch (a.hair) {
      case 5: rect(5, 4, 14, 14, hc); rect(5, 4, 2, 14, hcD); break;
      case 9:
        rows([[1, 9, 14], [2, 7, 16], [3, 6, 17], [4, 5, 18], [5, 5, 18], [6, 4, 19], [7, 4, 19], [8, 4, 19], [9, 4, 19], [10, 4, 19], [11, 5, 18], [12, 5, 18], [13, 6, 17]], hc);
        for (let y = 4; y <= 12; y++) put(y < 6 || y > 10 ? 5 : 4, y, hcD);
        rows([[2, 10, 12]], hcL); break;
      case 8: rect(3, 7, 3, 8, hc); rect(18, 7, 3, 8, hc); rect(3, 7, 1, 8, hcD); rect(18, 7, 1, 8, hcD); put(4, 7, hcL); put(19, 7, hcL); break;
      case 6: rect(10, 1, 4, 3, hc); put(10, 1, hcD); put(12, 1, hcL); break;
      case 10: rect(6, 4, 12, 11, hc); rect(6, 4, 1, 11, hcD); break;
      case 12: rows([[3, 16, 18], [4, 17, 19], [5, 18, 20], [6, 18, 20], [7, 19, 20], [8, 19, 20], [9, 19, 20], [10, 19, 19]], hc); put(20, 6, hcD); put(20, 7, hcD); put(17, 4, ac); break;
      case 13: case 23: rect(5, 6, 2, 12, hc); rect(17, 6, 2, 12, hc); for (let y = 7; y < 18; y += 2) { put(5, y, hcD); put(18, y, hcD); } break;
      case 16: rect(5, 4, 14, 16, hc); rect(5, 4, 1, 16, hcD); break;
      case 20: rect(6, 1, 4, 4, hc); rect(14, 1, 4, 4, hc); put(6, 1, hcD); put(14, 1, hcD); put(8, 1, hcL); put(16, 1, hcL); break;
      case 22: rect(7, 12, 10, 7, hc); rect(7, 12, 1, 7, hcD); break;
    }
    if (a.extra === 5) { rows([[2, 9, 14], [3, 7, 16], [4, 6, 17]], sh); rect(5, 5, 2, 13, sh); rect(17, 5, 2, 13, sh); rect(5, 5, 1, 13, shD); }

    /* ---- outfit ---- */
    const base = (c = sh, d = shD, l = shL) => { rows(BODY, c); rect(4, 20, 2, 4, d); rows([[18, 14, 16], [19, 15, 18]], l); };
    let afterNeck = null;
    switch (a.outfit) {
      case 0: base(); afterNeck = () => { rows([[18, 10, 13]], skD); const dot = sh === PAL.shirt[0] ? '#ff2e88' : shD; put(11, 19, dot); put(12, 19, dot); }; break;
      case 1: base(); rows([[18, 7, 9], [18, 14, 16]], shD); rect(8, 22, 8, 2, shD); rows([[22, 8, 15]], shade(sh, -.45)); put(10, 19, '#e8e3ff'); put(10, 20, '#e8e3ff'); put(13, 19, '#e8e3ff'); put(13, 20, '#e8e3ff');
        afterNeck = () => { rows([[17, 8, 9], [17, 14, 15]], sh); rows([[18, 10, 13]], shade(sh, -.5)); }; break;
      case 2: base(); rect(10, 18, 4, 6, ac); rect(9, 19, 1, 5, shD); rect(14, 19, 1, 5, shD); afterNeck = () => rows([[18, 10, 13]], skD); break;
      case 3: base(); rows([[18, 7, 9], [18, 14, 16]], shL); rect(12, 19, 1, 5, '#c0c7d6'); put(12, 20, ac); rect(10, 18, 2, 2, ac); rows([[19, 5, 7]], shL); afterNeck = () => put(10, 18, skD); break;
      case 4: base(); rows([[18, 6, 9], [19, 6, 9], [18, 14, 17], [19, 14, 17]], shD); rows([[22, 4, 19]], shade(sh, -.45)); put(11, 22, '#ffe600'); put(12, 22, '#ffe600'); put(9, 20, shD); put(14, 20, shD); put(9, 21, shD); put(14, 21, shD);
        afterNeck = () => rows([[18, 10, 13]], skD); break;
      case 5: base(); afterNeck = () => { rect(9, 16, 6, 3, sh); rows([[17, 9, 14]], shD); rows([[16, 9, 14]], shL); }; break;
      case 6: base(); rows([[18, 10, 13], [19, 10, 13], [20, 11, 12]], '#f4f4f8'); rect(11, 19, 2, 5, ac); rows([[18, 11, 12]], acD); put(9, 19, shD); put(9, 20, shD); put(10, 21, shD); put(14, 19, shD); put(14, 20, shD); put(13, 21, shD); break;
      case 7: rows(BODY, sk); rect(4, 20, 2, 4, skD); rect(7, 19, 10, 5, sh); rows([[18, 8, 8], [18, 15, 15]], sh); rect(7, 20, 1, 4, shD); afterNeck = () => rows([[18, 9, 14], [19, 10, 13]], sk); break;
      case 8: base(); rect(5, 19, 1, 5, ac); rect(18, 19, 1, 5, ac); rect(12, 18, 1, 6, '#f4f4f8'); rows([[18, 9, 11], [18, 13, 14]], ac); break;
      case 9: base(); rect(4, 19, 3, 5, ac); rect(17, 19, 3, 5, ac); rect(4, 20, 1, 4, acD); rows([[18, 8, 15]], ac); rows([[18, 10, 13]], '#f4f4f8'); rect(8, 20, 2, 2, '#f4f4f8'); afterNeck = () => rows([[18, 10, 13]], skD); break;
      case 10: base(); rows([[22, 4, 19], [23, 4, 19]], acD); afterNeck = () => { rows([[18, 10, 13], [19, 11, 12]], sk); [[9, 18], [10, 19], [11, 20], [12, 21], [14, 18], [13, 19], [12, 20]].forEach(([x, y]) => put(x, y, ac)); }; break;
      case 11: base(shade(sh, -.1), shD, shL); rows([[20, 4, 19], [22, 4, 19]], shD); rows([[18, 3, 7], [19, 3, 7], [20, 3, 7], [18, 16, 20], [19, 16, 20], [20, 16, 20]], shL); rows([[20, 3, 7], [20, 16, 20]], shD); rect(11, 20, 2, 2, ac); put(11, 20, acL); break;
      case 12: { const d = shade(sh, -.6); base(d, shade(d, -.3), shade(d, .15)); rect(9, 19, 1, 5, ac); rect(14, 19, 1, 5, ac); rows([[21, 4, 8], [21, 15, 19], [18, 9, 14]], ac); put(9, 20, acL); put(14, 22, acL); afterNeck = () => rows([[18, 10, 13]], skD); break; }
      case 13: base(); rect(8, 20, 8, 4, ac); rect(8, 18, 1, 3, ac); rect(15, 18, 1, 3, ac); put(8, 20, '#ffe600'); put(15, 20, '#ffe600'); rect(8, 22, 8, 1, acD); afterNeck = () => rows([[18, 10, 13]], skD); break;
      case 14: rows([[18, 7, 16], [19, 4, 19], [20, 4, 19], [21, 4, 19], [22, 4, 19], [23, 4, 19]], sh); rect(4, 20, 2, 4, shD); rows([[20, 4, 19], [22, 4, 19]], shD); rows([[19, 15, 19]], shL); afterNeck = () => { rows([[17, 8, 15], [18, 8, 15]], sh); rows([[17, 8, 9]], shD); }; break;
      case 15: { const m = shade(sh, -.4); base(m, shade(m, -.3), shade(m, .25)); rows([[19, 5, 7], [19, 16, 18]], shade(m, .35)); rect(10, 20, 4, 2, ac); rows([[20, 10, 13]], acL); put(5, 21, '#9aa3b5'); put(18, 21, '#9aa3b5'); afterNeck = () => { rect(9, 16, 6, 2, '#9aa3b5'); rows([[17, 9, 14]], '#5c6378'); }; break; }
      case 16: base(); for (let y = 19; y < 24; y++) for (let x = 4; x < 20; x++) if (inBody(x, y) && (x % 3 === 0 || y % 3 === 0)) put(x, y, shD); rows([[18, 8, 9], [18, 14, 15]], shL); rect(10, 18, 4, 2, ac); afterNeck = () => rows([[18, 10, 13]], skD); break;
      case 17: base(); afterNeck = () => { rows([[16, 8, 15], [17, 8, 15], [18, 9, 15]], ac); rows([[17, 8, 15]], acD); rect(14, 19, 2, 4, ac); put(14, 23, acL); put(15, 23, acL); }; break;
      default: base();
    }
    rect(10, 16, 4, 2, skD);
    if (afterNeck) afterNeck();
    /* ---- head ---- */
    rect(6, 10, 1, 2, skD); rect(17, 10, 1, 2, sk);
    rows([[5, 8, 15], [6, 7, 16], [7, 7, 16], [8, 7, 16], [9, 7, 16], [10, 7, 16], [11, 7, 16], [12, 7, 16], [13, 7, 16], [14, 8, 15], [15, 9, 14]], sk);
    for (let y = 7; y <= 13; y++) put(7, y, skD);
    put(8, 14, skD); put(9, 15, skD); put(15, 7, skL); put(15, 8, skL);

    /* ---- face details under the eyes/mouth ---- */
    const jaw = [[11, 7, 8], [12, 7, 8], [13, 7, 8], [11, 15, 16], [12, 15, 16], [13, 15, 16], [14, 8, 15], [15, 9, 14]];
    switch (a.face) {
      case 1: put(8, 11, skDD); put(9, 12, skDD); put(15, 11, skDD); put(14, 12, skDD); break;
      case 2: rows([[12, 8, 9], [12, 14, 15]], '#ff8fb3'); break;
      case 4: rows(jaw, hc); rows([[16, 10, 13]], hc); rows([[15, 9, 9]], hcD); break;
      case 5: rows([[15, 10, 13]], hc); rows([[16, 11, 12]], hc); break;
      case 6: rows(jaw, (x, y) => (x + y) % 2 ? sk === PAL.skin[0] ? skD : skD : skDD); for (const [y, x0, x1] of jaw) for (let x = x0; x <= x1; x++) if ((x + y) % 2) put(x, y, skDD); else put(x, y, sk); put(8, 14, skD); break;
      case 8: rows([[11, 9, 10], [11, 13, 14]], '#00e5ff'); put(9, 12, '#00e5ff'); put(14, 12, '#00e5ff'); break;
      case 10: put(15, 12, '#9b5cff'); put(14, 12, '#c9a8ff'); put(15, 11, '#9b5cff'); put(15, 13, '#9b5cff'); put(16, 12, '#9b5cff'); break;
      case 11: [[8, 11], [8, 12], [9, 12], [9, 13], [15, 8], [16, 8], [16, 9], [15, 12], [16, 12]].forEach(([x, y]) => put(x, y, '#00e5ff')); put(9, 13, '#b8fbff'); put(16, 9, '#b8fbff'); break;
    }
    /* ---- eyes (left 9-10, right 13-14, row 10) ---- */
    const std = () => { put(9, 10, W); put(10, 10, OUT); put(13, 10, W); put(14, 10, OUT); };
    switch (a.eyes) {
      case 0: std(); break;
      case 1: put(8, 10, OUT); put(9, 9, OUT); put(10, 10, OUT); put(13, 10, OUT); put(14, 9, OUT); put(15, 10, OUT); break;
      case 2: rect(9, 9, 2, 2, W); put(10, 10, OUT); rect(13, 9, 2, 2, W); put(14, 10, OUT); break;
      case 3: rows([[10, 9, 10], [10, 13, 14]], OUT); rows([[9, 9, 10], [9, 13, 14]], skD); break;
      case 4: put(9, 10, W); put(10, 10, OUT); rows([[10, 13, 14]], OUT); break;
      case 5: rows([[10, 9, 10], [10, 13, 14]], '#00e5ff'); put(10, 10, '#c9fdff'); put(14, 10, '#c9fdff'); rows([[9, 9, 10], [9, 13, 14]], '#007a8a'); break;
      case 6: std(); put(8, 8, OUT); put(9, 8, OUT); put(10, 9, OUT); put(13, 9, OUT); put(14, 8, OUT); put(15, 8, OUT); break;
      case 7: rect(9, 9, 2, 2, '#ff2e88'); rect(13, 9, 2, 2, '#ff2e88'); put(9, 9, '#ff9cc8'); put(13, 9, '#ff9cc8'); put(10, 11, '#ff2e88'); put(14, 11, '#ff2e88'); break;
      case 8: [[8, 9], [10, 9], [9, 10], [8, 11], [10, 11], [13, 9], [15, 9], [14, 10], [13, 11], [15, 11]].forEach(([x, y]) => put(x, y, OUT)); break;
      case 9: [[9, 9], [8, 10], [9, 10], [10, 10], [9, 11], [14, 9], [13, 10], [14, 10], [15, 10], [14, 11]].forEach(([x, y]) => put(x, y, '#ffe600')); put(9, 10, '#fff9b0'); put(14, 10, '#fff9b0'); break;
      case 10: rows([[9, 8, 15], [11, 8, 15]], '#2a2440'); rows([[10, 8, 15]], '#ff3b3b'); put(10, 10, '#ffb3b3'); put(11, 10, '#ffb3b3'); break;
      case 11: rect(9, 9, 2, 3, OUT); rect(13, 9, 2, 3, OUT); put(9, 9, W); put(13, 9, W); put(10, 11, '#5a4a8a'); put(14, 11, '#5a4a8a'); put(8, 9, OUT); put(15, 9, OUT); break;
      case 12: std(); rows([[11, 9, 10], [11, 13, 14]], skDD); break;
      case 13: rows([[10, 9, 10], [10, 13, 14]], '#ff3b3b'); put(10, 10, '#ffc2c2'); put(14, 10, '#ffc2c2'); rows([[9, 9, 10], [9, 13, 14]], '#8a0f1f'); break;
    }
    /* ---- mouth (rows 13-14) ---- */
    switch (a.mouth) {
      case 0: put(10, 13, OUT); put(11, 14, OUT); put(12, 14, OUT); put(13, 13, OUT); break;
      case 1: rows([[13, 10, 13]], W); put(9, 13, OUT); put(14, 13, OUT); rows([[14, 10, 13]], OUT); break;
      case 2: rows([[13, 11, 12]], OUT); break;
      case 3: rect(11, 13, 2, 2, OUT); break;
      case 4: put(10, 13, OUT); put(11, 14, OUT); put(12, 14, OUT); put(13, 13, OUT); put(12, 15, '#ff5fa2'); break;
      case 5: put(11, 14, OUT); put(12, 14, OUT); put(13, 13, OUT); break;
      case 6: rows([[13, 10, 13]], OUT); put(10, 14, W); put(13, 14, W); break;
      case 7: put(10, 14, OUT); put(11, 13, OUT); put(12, 13, OUT); put(13, 14, OUT); break;
      case 8: rect(11, 13, 2, 3, OUT); put(11, 15, '#ff5fa2'); put(12, 15, '#ff5fa2'); break;
      case 9: put(12, 13, OUT); put(12, 14, OUT); put(13, 13, skD); break;
      case 10: [[10, 13], [11, 14], [12, 13], [13, 14], [14, 13]].forEach(([x, y]) => put(x, y, OUT)); break;
      case 11: rows([[13, 11, 13]], W); put(12, 13, '#ffd34d'); rows([[14, 11, 13]], OUT); put(10, 13, OUT); put(14, 12, OUT); break;
      case 12: put(10, 13, OUT); put(11, 14, OUT); put(12, 14, OUT); put(13, 13, OUT); put(11, 15, '#ff5fa2'); put(12, 15, '#e0457f'); break;
    }
    /* ---- face details over everything ---- */
    switch (a.face) {
      case 3: case 4: rows([[12, 10, 13]], hc); put(9, 13, hc); put(14, 13, hc); if (a.face === 4) put(9, 13, hc); break;
      case 5: rows([[12, 10, 13]], hc); break;
      case 7: [[8, 8], [9, 9], [10, 11], [11, 12]].forEach(([x, y]) => put(x, y, '#d46a6a')); break;
      case 9: put(11, 12, '#c0c7d6'); break;
      case 12: rect(13, 9, 3, 3, OUT); rows([[8, 7, 12]], OUT); put(16, 9, OUT); put(14, 9, '#2a2440'); break;
      case 13: rows([[12, 13, 15]], '#f2c49b'); put(14, 12, '#e0a878'); break;
    }

    /* ---- hair in front ---- */
    const shortHair = () => { rows([[3, 8, 15], [4, 7, 16], [5, 6, 17], [6, 6, 17], [7, 6, 7], [7, 16, 17], [8, 6, 7], [8, 16, 17]], hc); rows([[3, 10, 12]], hcL); rows([[5, 6, 6], [6, 6, 6], [7, 6, 6], [8, 6, 6]], hcD); };
    switch (a.hair) {
      case 0: put(13, 6, skL); put(14, 6, skL); break;
      case 1: rows([[5, 8, 15], [6, 7, 16]], hcD); rows([[5, 10, 12]], hc); break;
      case 2: case 5: case 6: case 8: case 12: case 20: shortHair(); break;
      case 3: rows([[2, 9, 16], [3, 7, 17], [4, 6, 17], [5, 6, 17], [6, 6, 13], [7, 6, 11], [8, 6, 9], [9, 6, 7], [6, 16, 17], [7, 16, 17]], hc); rows([[2, 11, 14], [3, 12, 15]], hcL); rows([[6, 6, 7], [7, 6, 6], [8, 6, 6]], hcD); break;
      case 4: rows([[1, 8, 8], [1, 12, 12], [1, 16, 16], [2, 8, 9], [2, 11, 13], [2, 15, 16], [3, 7, 17], [4, 6, 17], [5, 6, 17], [6, 6, 8], [6, 11, 12], [6, 15, 17], [7, 6, 7], [7, 16, 17]], hc); put(12, 1, hcL); put(12, 2, hcL); put(8, 1, hcL); rows([[5, 6, 6], [6, 6, 6], [7, 6, 6]], hcD); break;
      case 7: rows([[5, 8, 9], [5, 14, 15], [6, 7, 9], [6, 14, 16]], shade(sk, -.35)); rows([[0, 11, 12], [1, 11, 12], [2, 10, 13], [3, 10, 13], [4, 10, 13], [5, 10, 13]], hc); put(12, 0, hcL); put(12, 1, hcL); put(10, 3, hcD); put(10, 4, hcD); break;
      case 9: rows([[4, 6, 17], [5, 6, 17], [6, 6, 8], [6, 15, 17]], hc); rows([[4, 10, 13]], hcL); break;
      case 10: rows([[3, 8, 15], [4, 7, 16], [5, 6, 17], [6, 6, 17], [7, 6, 8], [7, 15, 17]], hc); rect(6, 8, 2, 6, hc); rect(16, 8, 2, 6, hc); rows([[3, 10, 12]], hcL); rect(6, 5, 1, 9, hcD); break;
      case 11: rows([[5, 7, 9], [6, 7, 9]], shade(sk, -.35)); rows([[3, 9, 16], [4, 9, 17], [5, 10, 17], [6, 12, 17], [7, 14, 17]], hc); rect(16, 8, 2, 8, hc); rows([[3, 11, 14]], hcL); rect(17, 8, 1, 8, hcD); break;
      case 13: case 23: {
        rows([[3, 8, 15], [4, 7, 16], [5, 6, 17]], hc); rect(6, 6, 1, 8, hc); rect(17, 6, 1, 8, hc);
        [[8, 4], [10, 4], [12, 4], [14, 4], [6, 8], [17, 9], [6, 11], [17, 12]].forEach(([x, y]) => put(x, y, hcD));
        if (a.hair === 23) { [[5, 17], [6, 17], [17, 17], [18, 17], [6, 13], [17, 13]].forEach(([x, y]) => put(x, y, '#00e5ff')); put(5, 17, '#b8fbff'); put(18, 17, '#b8fbff'); }
        break;
      }
      case 14: rows([[0, 10, 15], [1, 9, 16], [2, 8, 16], [3, 8, 16], [4, 7, 16], [5, 7, 16], [6, 7, 8], [6, 15, 16]], hc); rows([[0, 11, 13], [1, 11, 13]], hcL); rows([[5, 7, 7], [6, 7, 7]], hcD); break;
      case 15: rows([[2, 9, 10], [2, 13, 15], [3, 7, 17], [4, 6, 17], [5, 6, 17], [6, 6, 9], [6, 11, 13], [6, 15, 17], [7, 6, 8], [7, 12, 12], [7, 16, 17], [8, 6, 7], [8, 16, 17], [9, 6, 6], [9, 17, 17]], hc); put(10, 2, hcL); put(14, 3, hcL); rows([[5, 6, 6], [6, 6, 6]], hcD); break;
      case 16: rows([[3, 8, 15], [4, 7, 16], [5, 6, 17], [6, 6, 17], [7, 6, 17]], hc); rect(6, 8, 2, 8, hc); rect(16, 8, 2, 8, hc); rows([[3, 10, 12]], hcL); rect(6, 5, 1, 11, hcD); break;
      case 17: shortHair(); put(11, 4, hcD); put(12, 4, hcD); for (let y = 8; y <= 21; y++) { const c = y % 2 ? hc : hcD; put(6, y, c); put(7, y, y % 2 ? hcD : hc); put(16, y, c); put(17, y, y % 2 ? hcD : hc); } rows([[21, 6, 7], [21, 16, 17]], ac); break;
      case 18: rows([[3, 8, 15], [4, 7, 16], [5, 6, 17], [6, 6, 10], [6, 13, 17], [7, 6, 9], [7, 14, 17], [8, 6, 8], [8, 15, 17], [9, 6, 7], [9, 16, 17]], hc); put(11, 4, hcD); put(12, 4, hcD); put(11, 5, hcD); put(12, 5, hcD); rows([[3, 9, 10], [3, 13, 14]], hcL); break;
      case 19: rows([[3, 8, 15], [4, 7, 16], [5, 7, 16]], hc); [[9, 4], [11, 4], [13, 4], [10, 3], [12, 3]].forEach(([x, y]) => put(x, y, hcL)); rows([[6, 6, 6], [6, 17, 17], [7, 6, 6], [7, 17, 17], [8, 6, 6], [8, 17, 17]], hcD); break;
      case 21: rows([[0, 8, 8], [0, 11, 12], [0, 15, 15], [1, 7, 8], [1, 11, 12], [1, 15, 16], [2, 7, 9], [2, 10, 13], [2, 14, 16], [3, 7, 16], [4, 7, 16], [5, 7, 16]], hc); [[8, 0], [11, 0], [15, 0], [8, 1], [12, 1]].forEach(([x, y]) => put(x, y, hcL)); rows([[5, 6, 6], [6, 6, 7], [6, 16, 17]], shade(sk, -.35)); break;
      case 22: rows([[2, 9, 11], [2, 13, 14], [3, 7, 16], [4, 6, 17], [5, 6, 17], [6, 6, 9], [6, 12, 17], [7, 6, 7], [7, 16, 17], [8, 6, 7], [8, 16, 17]], hc); rows([[3, 9, 11]], hcL); rect(6, 9, 1, 4, hc); rect(17, 9, 1, 4, hc); break;
      case 24: rows([[0, 9, 9], [0, 14, 14], [1, 8, 9], [1, 11, 11], [1, 14, 15], [2, 8, 10], [2, 11, 12], [2, 13, 15], [3, 7, 16], [4, 7, 16], [5, 6, 17], [6, 6, 17], [7, 6, 7], [7, 16, 17]], (x, y) => y <= 1 ? '#ffe600' : y <= 3 ? '#ff8a1f' : '#ff3b3b'); put(11, 1, '#fff59a'); break;
    }

    /* ---- gear ---- */
    const phones = cup => { const band = '#2a2440'; rows([[2, 8, 15], [3, 6, 7], [3, 16, 17], [4, 5, 6], [4, 17, 18]], band); rect(5, 5, 1, 4, band); rect(18, 5, 1, 4, band); rect(4, 9, 3, 4, cup); rect(17, 9, 3, 4, cup); put(5, 9, shade(cup, .45)); put(18, 9, shade(cup, .45)); put(4, 12, shade(cup, -.4)); put(19, 12, shade(cup, -.4)); };
    switch (a.extra) {
      case 1: phones('#ff2e88'); break;
      case 2: rect(7, 9, 10, 2, '#00e5ff'); rows([[9, 8, 10]], '#c9fdff'); put(6, 9, '#2a2440'); put(17, 9, '#2a2440'); rows([[10, 13, 16]], '#00a8bd'); break;
      case 3: rect(8, 9, 3, 2, OUT); rect(13, 9, 3, 2, OUT); rows([[9, 11, 12]], OUT); put(9, 9, '#8a7cff'); put(14, 9, '#8a7cff'); break;
      case 4: rows([[2, 9, 15], [3, 8, 16], [4, 7, 16], [5, 7, 16]], sh); rows([[5, 3, 7]], shD); put(12, 3, '#00e5ff'); put(13, 3, '#00e5ff'); rows([[2, 11, 13]], shL); break;
      case 5: rows([[2, 9, 14], [3, 7, 16], [4, 6, 17]], sh); rect(5, 5, 2, 12, sh); rect(17, 5, 2, 12, sh); rect(5, 5, 1, 12, shD); rows([[2, 11, 13]], shL); break;
      case 6: rows([[12, 7, 16], [13, 7, 16], [14, 8, 15], [15, 9, 14]], '#ff2e88'); put(9, 13, '#ffd1e6'); put(12, 14, '#ffd1e6'); put(14, 12, '#ffd1e6'); put(7, 12, '#b0145a'); put(7, 13, '#b0145a'); break;
      case 7: rect(15, 9, 2, 3, '#9aa3b5'); put(16, 10, '#ff3b3b'); put(15, 11, '#5c6378'); put(17, 10, '#5c6378'); break;
      case 8: rows([[2, 9, 14], [3, 7, 16], [4, 6, 17], [5, 6, 17]], ac); rows([[6, 6, 17]], acD); put(11, 1, W); put(12, 1, W); rows([[3, 10, 12]], acL); break;
      case 9: phones('#ff2e88'); rows([[0, 7, 7], [1, 7, 8], [0, 16, 16], [1, 15, 16]], '#ff2e88'); put(7, 1, '#ffd1e6'); put(16, 1, '#ffd1e6'); put(5, 11, '#00e5ff'); put(18, 11, '#00e5ff'); break;
      case 10: rows([[1, 8, 8], [1, 11, 12], [1, 15, 15], [2, 8, 9], [2, 11, 12], [2, 14, 15], [3, 8, 15], [4, 8, 15]], '#ffe600'); rows([[4, 8, 15]], '#b8a300'); put(10, 3, '#ff2e88'); put(13, 3, '#00e5ff'); put(11, 1, '#fff59a'); break;
      case 11: [[8, 4], [7, 3], [7, 2], [6, 1], [15, 4], [16, 3], [16, 2], [17, 1]].forEach(([x, y]) => put(x, y, '#ff3b3b')); put(8, 4, '#8a0f1f'); put(15, 4, '#8a0f1f'); put(6, 1, '#ffb3b3'); put(17, 1, '#ffb3b3'); break;
      case 12: rows([[6, 6, 17]], ac); put(18, 6, ac); put(18, 7, acD); put(19, 8, acD); break;
      case 13: { const f = '#ffd34d'; rows([[9, 8, 11], [11, 8, 11], [9, 12, 15], [11, 12, 15]], f); put(8, 10, f); put(11, 10, f); put(12, 10, f); put(15, 10, f); break; }
      case 14: rect(7, 8, 10, 4, '#2a2440'); rect(8, 9, 8, 2, '#9b5cff'); rows([[9, 8, 10]], '#d2b8ff'); put(6, 9, '#2a2440'); put(17, 9, '#2a2440'); put(15, 10, '#00e5ff'); break;
      case 15: rect(8, 11, 8, 5, '#3a3f5c'); rows([[15, 9, 14]], '#2a2f45'); rect(6, 12, 2, 3, '#5c6378'); rect(16, 12, 2, 3, '#5c6378'); put(6, 12, '#9aa3b5'); put(17, 12, '#9aa3b5'); rows([[13, 11, 12], [14, 10, 13]], '#1b1424'); break;
      case 16: rect(15, 1, 1, 4, '#9aa3b5'); put(15, 0, '#ff3b3b'); frontFx.push({ cells: [[15, 0, '#ffd1d1']], blink: 1.1 }); break;
      case 17: rect(8, 0, 8, 4, '#1b1424'); rows([[3, 8, 15]], ac); rows([[4, 6, 17]], '#1b1424'); rect(9, 0, 1, 3, '#3a2a5a'); break;
      case 18: { const st = (cx) => { [[cx, 9], [cx - 1, 10], [cx, 10], [cx + 1, 10], [cx, 11]].forEach(([x, y]) => put(x, y, '#ffe600')); put(cx, 10, '#ff2e88'); }; st(9); st(14); rows([[10, 11, 12]], OUT); break; }
      case 19: rows([[2, 8, 15], [3, 7, 16], [4, 7, 16]], ac); rows([[5, 5, 18]], acD); rows([[4, 7, 16]], acD); rows([[2, 10, 12]], acL); break;
      case 20: phones('#2a2440'); [[6, 13], [7, 14], [8, 14]].forEach(([x, y]) => put(x, y, '#2a2440')); put(9, 14, '#ff2e88'); put(5, 10, '#ff2e88'); put(18, 10, '#ff2e88'); break;
      case 21: [[13, 2], [13, 3], [15, 2], [15, 3], [14, 3]].forEach(([x, y]) => put(x, y, ac)); put(14, 3, acD); put(13, 2, acL); break;
      case 22: put(6, 11, W); put(17, 11, W); put(6, 12, '#c0c7d6'); put(17, 12, '#c0c7d6'); break;
      case 23: rows([[5, 6, 17]], '#2a2440'); rect(8, 4, 3, 2, '#ff8a1f'); rect(13, 4, 3, 2, '#ff8a1f'); put(8, 4, '#ffe0b3'); put(13, 4, '#ffe0b3'); break;
      case 24: rows([[6, 6, 17]], '#f2f0ff'); put(11, 6, '#ff3b3b'); put(12, 6, '#ff3b3b'); [[18, 6], [19, 7], [19, 8], [20, 9]].forEach(([x, y]) => put(x, y, '#f2f0ff')); break;
    }

    /* ---- outline ---- */
    const RB = ['#ff3b3b', '#ff8a1f', '#ffe600', '#00ff9c', '#00e5ff', '#2b5cff', '#9b5cff'];
    const outC = y => a.flair === 7 ? '#ff2e88' : a.flair === 8 ? '#00e5ff' : a.flair === 9 ? RB[Math.floor(y / 3.5) % RB.length] : a.flair === 15 ? '#8a5a00' : OUT;
    const o = g.map(r => r.slice());
    const edge = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!g[y][x] && (g[y - 1]?.[x] || g[y + 1]?.[x] || g[y][x - 1] || g[y][x + 1])) { o[y][x] = outC(y); edge.push([x, y]); }
    const free = (x, y) => x >= 0 && y >= 0 && x < N && y < N && !o[y][x];
    const ring = (from, col) => { const out = []; for (const [x, y] of from) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (free(nx, ny) && !out.some(p => p[0] === nx && p[1] === ny)) out.push([nx, ny, col]); } return out; };

    /* ---- flair ---- */
    const scatter = (n, seed, cols, test = () => true) => { const out = []; for (let i = 0; i < 400 && out.length < n; i++) { const x = Math.floor(hash(i, seed) * N), y = Math.floor(hash(seed, i) * N); if (free(x, y) && test(x, y)) out.push([x, y, cols[i % cols.length]]); } return out; };
    switch (a.flair) {
      case 1: [[2, 3], [20, 2], [3, 15], [21, 13], [19, 20]].forEach(([x, y], i) => frontFx.push({ cells: [[x, y, '#fff59a'], [x - 1, y, '#ffe600'], [x + 1, y, '#ffe600'], [x, y - 1, '#ffe600'], [x, y + 1, '#ffe600']], twinkle: 1.4, begin: i * .3 })); break;
      case 2: { const note = (x, y, c) => [[x + 2, y, c], [x + 2, y + 1, c], [x + 2, y + 2, c], [x, y + 2, c], [x + 1, y + 2, c], [x, y + 3, c], [x + 1, y + 3, c], [x + 3, y, c]]; frontFx.push({ cells: [...note(1, 4, '#00e5ff'), ...note(19, 13, '#ff2e88')], bob: .9 }); break; }
      case 4: { const heart = (x, y) => [[x, y, '#ff2e88'], [x + 2, y, '#ff2e88'], [x, y + 1, '#ff2e88'], [x + 1, y + 1, '#ff2e88'], [x + 2, y + 1, '#ff2e88'], [x + 1, y + 2, '#ff2e88'], [x, y, '#ff9cc8']]; frontFx.push({ cells: [...heart(1, 3), ...heart(20, 14)], twinkle: 1.1 }); frontFx.push({ cells: heart(2, 17), twinkle: 1.1, begin: .55 }); break; }
      case 5: { const bolt = (x, y) => [[x + 1, y, '#ffe600'], [x, y + 1, '#ffe600'], [x + 1, y + 1, '#ffe600'], [x + 1, y + 2, '#fff59a'], [x, y + 3, '#ffe600'], [x, y + 4, '#ffe600']]; frontFx.push({ cells: [...bolt(1, 2), ...bolt(20, 12)], twinkle: .8 }); frontFx.push({ cells: bolt(21, 1), twinkle: .8, begin: .4 }); break; }
      case 6: {
        const flame = (shift) => { const out = []; for (let x = 0; x < N; x++) { const h = 3 + Math.floor(hash(x, 9 + shift) * 7); for (let y = N - h; y < N; y++) if (free(x, y)) { const t = (N - y) / h; out.push([x, y, t > .75 ? '#ffe600' : t > .4 ? '#ff8a1f' : '#ff3b3b']); } } return out; };
        backFx.push({ frames: [flame(0), flame(5)], dur: .5 }); break;
      }
      case 7: case 8: backFx.push({ cells: ring(edge, rgba(a.flair === 7 ? '#ff2e88' : '#00e5ff', .35)) }); break;
      case 10: {
        const ghost = (dx, col, ys) => { const out = []; for (const y of ys) for (let x = 0; x < N; x++) if (o[y][x] && free(x + dx, y)) out.push([x + dx, y, col]); return out; };
        frontFx.push({ frames: [[...ghost(2, rgba('#00e5ff', .7), [7, 8, 16, 17]), ...ghost(-2, rgba('#ff2e88', .7), [11, 12, 20])], []], dur: 1.6, weights: [.25, .75] }); break;
      }
      case 11: backFx.push({ cells: scatter(26, 4, [rgba('#9fd8ff', .55)]).flatMap(([x, y, c]) => [[x, y, c], [x - 1, y + 1, c]]) }); break;
      case 12: { const st = scatter(14, 7, ['#ffffff', '#ffe600', '#00e5ff']); backFx.push({ cells: st.slice(0, 8) }); backFx.push({ cells: st.slice(8), twinkle: 1.3 }); break; }
      case 13: { const out = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = Math.hypot(x + .5 - 12, y + .5 - 10); if (d < 11.5 && free(x, y)) out.push([x, y, d > 10.6 ? OUT : d < 3 ? '#ff2e88' : Math.floor(d) % 3 === 0 ? '#2b2142' : '#16101f']); } backFx.push({ cells: out }); break; }
      case 14: { const col = sft => { const out = []; for (let x = 0; x < N; x += 2) { const head = Math.floor(hash(x, 3) * N + sft) % N; for (let k = 0; k < 6; k++) { const y = (head - k + N) % N; if (free(x, y)) out.push([x, y, k === 0 ? '#c9ffe6' : k < 3 ? '#00ff9c' : '#0a6b3e']); } } return out; }; backFx.push({ frames: [col(0), col(3), col(6), col(9)], dur: 1.2 }); break; }
      case 15: { const r1 = ring(edge, rgba('#ffd34d', .55)); const r2 = ring(r1, rgba('#ffd34d', .25)); backFx.push({ cells: [...r1, ...r2] }); break; }
      case 16: frontFx.push({ cells: scatter(7, 11, ['#ffb3d1', '#ff9ac2']).flatMap(([x, y, c]) => [[x, y, c], [x + 1, y, '#ffd6e6']]), bob: 1.3 }); break;
      case 17: frontFx.push({ cells: scatter(16, 13, ['#ffffff', '#dfe8ff']), bob: 1.6 }); break;
      case 18: frontFx.push({ cells: scatter(16, 17, ['#ff2e88', '#00e5ff', '#ffe600', '#00ff9c', '#9b5cff']), twinkle: .9 }); break;
    }

    /* ---- backdrop ---- */
    const bg = PAL.bg[a.bg], bgD = shade(bg, -.22), bgT = shade(bg, -.45);
    const back = (x, y) => {
      switch (a.bg) {
        case 10: if (y < 13) return ['#0e0820', '#150b2e', '#1d0e3d', '#2a1250', '#3a1560'][Math.min(4, Math.floor(y / 2.6))]; return (y === 13 || y === 15 || y === 18 || y === 22 || ((x - 12) * 10) % ((y - 11) * 4) === 0) ? '#ff2e88' : '#15102b';
        case 11: { const bh = 12 + Math.floor(hash(Math.floor(x / 3), 2) * 8); if (y >= 24 - (24 - bh)) return (y > bh && x % 2 === 0 && y % 2 === 0 && hash(x, y) > .6) ? (hash(y, x) > .5 ? '#00e5ff' : '#ff2e88') : '#0b0616'; return y % 2 ? '#1a0b2e' : '#22103a'; }
        case 12: { const b = ['#2a1650', '#5c1240', '#a3195b', '#ff2e88', '#ff8a1f', '#ffe600']; const i = Math.min(5, Math.floor(y / 4)); return y > 12 && y % 3 === 0 ? '#2a1650' : b[i]; }
        case 13: return hash(x, y, 5) > .93 ? (hash(y, x, 5) > .5 ? '#ffffff' : '#7fefff') : (y % 2 ? '#06020e' : '#0a0418');
        case 14: return ((x >> 1) + (y >> 1)) % 2 ? '#231a33' : '#2e2147';
        case 15: return (x + y) % 9 < 2 ? '#fff1b0' : y % 2 ? '#d4a017' : '#e8b923';
        default: return y < 2 ? bgT : (y % 2 ? bgD : bg);
      }
    };

    /* ---- write SVG: backdrop, back fx, character, front fx ---- */
    const run = (get, skipNull) => { let s = ''; for (let y = 0; y < N; y++) { let x = 0; while (x < N) { const c = get(x, y); let w = 1; while (x + w < N && get(x + w, y) === c) w++; if (c || !skipNull) s += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${c}"/>`; x += w; } } return s; };
    const cells = list => list.filter(([x, y]) => x >= 0 && y >= 0 && x < N && y < N).map(([x, y, c]) => `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`).join('');
    const fx = f => {
      if (f.frames) {
        if (STILL) return cells(f.frames[0]);
        const n = f.frames.length, wts = f.weights || f.frames.map(() => 1 / n);
        let acc = 0; const keys = [0, ...wts.map(w => (acc += w))].slice(0, n).map(v => v.toFixed(3));
        return f.frames.map((fr, i) => `<g opacity="${i ? 0 : 1}"><animate attributeName="opacity" values="${f.frames.map((_, j) => j === i ? 1 : 0).join(';')}" keyTimes="${keys.join(';')}" dur="${f.dur}s" repeatCount="indefinite" calcMode="discrete"/>${cells(fr)}</g>`).join('');
      }
      if (STILL) return cells(f.cells);
      if (f.twinkle) return `<g><animate attributeName="opacity" values="1;.1;1" dur="${f.twinkle}s" begin="${f.begin || 0}s" repeatCount="indefinite" calcMode="discrete"/>${cells(f.cells)}</g>`;
      if (f.blink) return `<g><animate attributeName="opacity" values="1;0" dur="${f.blink}s" repeatCount="indefinite" calcMode="discrete"/>${cells(f.cells)}</g>`;
      if (f.bob) return `<g><animateTransform attributeName="transform" type="translate" values="0 0;0 -1" dur="${f.bob}s" repeatCount="indefinite" calcMode="discrete"/>${cells(f.cells)}</g>`;
      return cells(f.cells);
    };
    return run(back, false) + backFx.map(fx).join('') + run((x, y) => o[y][x], true) + frontFx.map(fx).join('');
  }

  const cache = new Map();
  function svg(a, size = 64) {
    a = norm(a);
    const k = Object.values(a).join('.');
    let body = cache.get(k);
    if (!body) { body = build(a); if (cache.size > 600) cache.clear(); cache.set(k, body); }
    return `<svg class="avsvg" viewBox="0 0 24 24" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
  }
  window.PixelAvatar = { AVK, PAL, NAMES, svg, random, norm, shade };
})();
