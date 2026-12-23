'use strict';
/* Procedural textures: every surface is computed here, no image files. */
window.AT = window.AT || {};
AT.rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
AT.hash = (x, y, s = 0) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
AT.clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
AT.lerp = (a, b, t) => a + (b - a) * t;
AT.smooth = (a, b, v) => { const t = AT.clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/* value noise for the terrain */
AT.noise = (x, y, s = 0) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), H = AT.hash;
  return AT.lerp(AT.lerp(H(xi, yi, s), H(xi + 1, yi, s), u), AT.lerp(H(xi, yi + 1, s), H(xi + 1, yi + 1, s), u), v);
};
AT.fbm = (x, y, o = 4, s = 0) => { let a = .5, r = 0, n = 0; for (let i = 0; i < o; i++) { r += a * AT.noise(x, y, s + i); n += a; a *= .5; x *= 2.03; y *= 2.03; } return r / n; };

AT.buildTextures = async (THREE, renderer, small, step) => {
  const { hash, clamp, lerp, smooth, rng } = AT, tex = {}, N = 512, aniso = Math.min(small ? 4 : 12, renderer.capabilities.getMaxAnisotropy());
  /* tileable fbm, reused by every material */
  const tile = (period, oct, seed) => {
    const out = new Float32Array(N * N); let amp = .5, sum = 0;
    for (let o = 0, p = period; o < oct; o++, p *= 2) {
      const g = new Float32Array(p * p); for (let i = 0; i < p * p; i++) g[i] = hash(i % p, i / p | 0, seed + o);
      for (let y = 0; y < N; y++) {
        const fy = y / N * p, yi = fy | 0, ty = fy - yi, v = ty * ty * (3 - 2 * ty), r0 = yi * p, r1 = (yi + 1) % p * p;
        for (let x = 0; x < N; x++) {
          const fx = x / N * p, xi = fx | 0, tx = fx - xi, u = tx * tx * (3 - 2 * tx), x1 = (xi + 1) % p;
          out[y * N + x] += amp * lerp(lerp(g[r0 + xi], g[r0 + x1], u), lerp(g[r1 + xi], g[r1 + x1], u), v);
        }
      } sum += amp; amp *= .52;
    }
    let mn = 9, mx = -9; for (const v of out) { if (v < mn) mn = v; if (v > mx) mx = v; }
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) / (mx - mn); return out;
  };
  const A = tile(4, 7, 11), B = tile(16, 5, 47), C = tile(64, 3, 83);
  const at = (arr, u, v) => arr[(((v * N) | 0) & (N - 1)) * N + (((u * N) | 0) & (N - 1))];
  const finish = (cv, srgb, rep = true) => {
    const t = new THREE.CanvasTexture(cv); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  /* fn(u,v,out) writes r,g,b (0..255) and a height (0..1); normals come from the height */
  const surface = (name, size, strength, fn) => {
    if (small) size /= 2;
    const cv = canvas(size), cx = cv.getContext('2d'), im = cx.createImageData(size, size), h = new Float32Array(size * size), o = [0, 0, 0, 0];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      fn((x + .5) / size, 1 - (y + .5) / size, o); const i = y * size + x;
      im.data[i * 4] = o[0]; im.data[i * 4 + 1] = o[1]; im.data[i * 4 + 2] = o[2]; im.data[i * 4 + 3] = 255; h[i] = o[3];
    }
    cx.putImageData(im, 0, 0);
    const nc = canvas(size), nx = nc.getContext('2d'), ni = nx.createImageData(size, size), k = strength * size / 1024, m = size - 1;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = (h[y * size + (x + 1 & m)] - h[y * size + (x - 1 & m)]) * k, dy = (h[(y - 1 & m) * size + x] - h[(y + 1 & m) * size + x]) * k, l = 1 / Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
      ni.data[i] = 127.5 - dx * l * 127.5; ni.data[i + 1] = 127.5 - dy * l * 127.5; ni.data[i + 2] = 127.5 + l * 127.5; ni.data[i + 3] = 255;
    }
    nx.putImageData(ni, 0, 0);
    tex[name] = finish(cv, true); tex[name + 'N'] = finish(nc, false);
  };
  /* irregular polygons */
  const vor = (u, v, n, seed, jit, r) => {
    const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y); let f1 = 9, f2 = 9, id = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const cx = xi + i, cy = yi + j, wx = (cx + n) % n, wy = (cy + n) % n, px = cx + .5 + (hash(wx, wy, seed) - .5) * jit, py = cy + .5 + (hash(wx, wy, seed + 1) - .5) * jit, d = Math.hypot(px - x, py - y);
      if (d < f1) { f2 = f1; f1 = d; id = wy * n + wx; } else if (d < f2) f2 = d;
    } r[0] = f1; r[1] = f2; r[2] = id;
  };
  const r = [0, 0, 0];

  await step('tex', .1);
  /* terracotta roof: flat tegulae with curved imbrices, 3.6 m square */
  surface('roof', 1024, 26, (u, v, o) => {
    const cx = u * 8, cy = v * 8, ci = cx | 0, ri = cy | 0, s = cx - ci, t = cy - ri, d = Math.min(s, 1 - s), side = s > .5 ? (ci + 1) % 8 : ci;
    const im = d < .19 ? Math.sqrt(1 - (d / .19) ** 2) : 0, id = im ? hash(side, ri, 5) : hash(ci, ri, 9), n = at(A, u * 2, v * 2), n2 = at(C, u * 3, v * 3);
    const lip = smooth(.0, .07, t), gap = im ? 1 : smooth(.19, .27, d);
    const sh = (.62 + .38 * gap) * (.55 + .45 * smooth(.9, 1, 1 - t + .92) + .45 * (1 - smooth(.86, 1, t))) * (.8 + .4 * n) * (.9 + .2 * n2);
    const a = .86 + id * .24, q = Math.max(0, n - .5) * 1.5;
    o[0] = clamp(lerp(160 * a, 112, q) * sh, 0, 255); o[1] = clamp(lerp((98 + id * 14) * a, 97, q) * sh, 0, 255); o[2] = clamp(lerp((67 + id * 10) * a, 74, q) * sh, 0, 255);
    o[3] = im * .62 + (1 - t) * .3 * lip + (d > .19 && d < .25 ? .1 : 0) + n2 * .03;
  });
  await step('tex', .25);
  /* street paving, irregular slabs, 7 m square */
  surface('paving', 1024, 15, (u, v, o) => {
    const wx = (at(B, u, v) - .5) * .016, wy = (at(B, v + .3, u) - .5) * .016; vor(u + wx, v + wy, 10, 3, .74, r);
    const gap = smooth(.01, .075, r[1] - r[0]), id = hash(r[2], 7, 1), n = at(A, u * 2, v * 2), f = at(C, u * 2, v * 2), l = (118 + id * 44 + (n - .5) * 46 + (f - .5) * 20) * (.56 + .44 * gap);
    o[0] = l * 1.04; o[1] = l * (1 + id * .015); o[2] = l * (.93 + id * .07); o[3] = gap * (.55 + id * .1) + f * .05 + n * .06;
  });
  /* forum pavement: ordered rectangular slabs, 6 m square */
  surface('slabs', 1024, 10, (u, v, o) => {
    const row = Math.floor(v * 8), x = u * 5 + hash(row, 2, 4) * .9, c = Math.floor(x) % 5, s = x - Math.floor(x), t = v * 8 - row, e = Math.min(s * 1.2, (1 - s) * 1.2, t * .75, (1 - t) * .75);
    const gap = smooth(.004, .03, e), id = hash(c, row, 6), n = at(A, u, v), f = at(C, u * 2, v * 2), l = (186 + id * 30 + (n - .5) * 40 + (f - .5) * 14) * (.5 + .5 * gap);
    o[0] = l; o[1] = l * .965; o[2] = l * .89; o[3] = gap * .5 + n * .08 + f * .03;
  });
  await step('tex', .4);
  /* lime plaster, 5 m square, tinted per wall */
  surface('plaster', 1024, 7, (u, v, o) => {
    const n = at(A, u, v), m = at(B, u * 2, v * 2), f = at(C, u * 4, v * 4), crack = smooth(.0, .012, Math.abs(at(A, v + .13, u + .37) - .5)), st = smooth(.6, .95, n), l = 230 + (m - .5) * 22 + (f - .5) * 14 - st * 26;
    const k = lerp(.8, 1, crack); o[0] = l * k; o[1] = l * k * (1 - st * .03); o[2] = l * k * (1 - st * .09); o[3] = m * .3 + f * .16 - st * .28 + crack * .12;
  });
  /* brick courses, 2.88 m square */
  surface('brick', 1024, 13, (u, v, o) => {
    const row = Math.floor(v * 32), x = u * 8 + (row & 1) * .5 + hash(row, 1, 2) * .2, c = Math.floor(x) % 8, s = x - Math.floor(x), t = v * 32 - row, e = Math.min(s * 4, (1 - s) * 4, t, 1 - t), g = smooth(.05, .24, e), id = hash(c, row, 3), n = at(A, u, v), f = at(C, u * 3, v * 3);
    const a = (.78 + id * .42) * (.78 + n * .44) * (.9 + f * .2);
    o[0] = clamp(lerp(168, 176 * a, g), 0, 255); o[1] = clamp(lerp(154, (100 + id * 20) * a, g), 0, 255); o[2] = clamp(lerp(134, (72 + id * 16) * a, g), 0, 255); o[3] = g * .5 + f * .1 + id * .08;
  });
  await step('tex', .55);
  /* split river cobbles with a double brick course every 0.62 m, 2.48 m square */
  surface('cobble', 1024, 16, (u, v, o) => {
    const b = v * 4 - Math.floor(v * 4), n = at(A, u, v), f = at(C, u * 3, v * 3);
    if (b < .2) { const row = b < .1 ? 0 : 1, x = u * 7 + row * .5 + Math.floor(v * 4) * .3, c = Math.floor(x), s = x - c, t = b * 10 % 1, g = smooth(.04, .16, Math.min(s * 3.4, (1 - s) * 3.4, t, 1 - t)), id = hash(c % 7, row + Math.floor(v * 4) * 2, 8), a = .76 + id * .4 + (n - .5) * .3; o[0] = clamp(lerp(170, 178 * a, g), 0, 255); o[1] = clamp(lerp(158, 104 * a, g), 0, 255); o[2] = clamp(lerp(138, 76 * a, g), 0, 255); o[3] = g * .5 + f * .08; return; }
    vor(u, v, 18, 21, .8, r); const g = smooth(.06, .26, r[1] - r[0]), id = hash(r[2], 3, 3), l = (104 + id * 72 + (n - .5) * 40) * (1 - r[0] * .25);
    o[0] = lerp(176, l * 1.02, g); o[1] = lerp(166, l, g); o[2] = lerp(146, l * (.9 + id * .12), g); o[3] = g * (.75 - r[0] * .5) + f * .06;
  });
  /* pale dressed stone, 3 m square */
  surface('stone', 512, 6, (u, v, o) => {
    const n = at(A, u, v), w = at(A, u * .5 + n * .1, v * 2), f = at(C, u * 2, v * 2), pit = f > .82 ? .78 : 1, l = (222 + (n - .5) * 34 - smooth(.6, .9, w) * 26 + (f - .5) * 14) * pit;
    o[0] = l; o[1] = l * .972; o[2] = l * .905; o[3] = f * .3 * pit + n * .25;
  });
  /* earth and gravel, 3 m square */
  surface('dirt', 512, 9, (u, v, o) => {
    vor(u, v, 34, 60, .9, r); const n = at(A, u, v), f = at(C, u * 2, v * 2), id = hash(r[2], 1, 1), p = id > .55 ? 1 - smooth(.18, .34, r[0]) : 0, l = 150 + (n - .5) * 54 + (f - .5) * 40;
    o[0] = lerp(l * 1.06, 130 + id * 70, p); o[1] = lerp(l * .93, 126 + id * 66, p); o[2] = lerp(l * .74, 112 + id * 62, p); o[3] = p * .5 + f * .25 + n * .2;
  });
  await step('tex', .72);
  /* short grass, 4 m square: value only, the colour comes from the landscape map */
  surface('grass', 1024, 8, (u, v, o) => {
    const n = at(A, u, v), a = at(C, u * 7, v * 2), b = at(C, u * 2 + .31, v * 7), f = Math.max(a, b), l = 128 + (f - .56) * 230 + (n - .5) * 60;
    o[0] = o[1] = o[2] = clamp(l, 30, 250); o[3] = f * .7 + n * .2;
  });
  /* planks, 2 m square */
  surface('wood', 512, 8, (u, v, o) => {
    const c = Math.floor(u * 8), s = u * 8 - c, g = smooth(.02, .08, Math.min(s, 1 - s)), id = hash(c, 0, 9), w = at(C, u * 4 + id, v * .25), n = at(A, u + id, v * .3), l = (150 + id * 40 + (w - .5) * 80 + (n - .5) * 50) * (.35 + .65 * g);
    o[0] = l; o[1] = l * .78; o[2] = l * .56; o[3] = g * .5 + w * .2;
  });
  /* noise for shaders: r broad, g medium, b fine */
  { const cv = canvas(N), cx = cv.getContext('2d'), im = cx.createImageData(N, N); for (let i = 0; i < N * N; i++) { im.data[i * 4] = A[i] * 255; im.data[i * 4 + 1] = B[i] * 255; im.data[i * 4 + 2] = C[i] * 255; im.data[i * 4 + 3] = 255; } cx.putImageData(im, 0, 0); tex.noise = finish(cv, false); }
  /* water ripples */
  { const s = 256, cv = canvas(s), cx = cv.getContext('2d'), im = cx.createImageData(s, s), h = (x, y) => at(B, (x & 255) / 256, (y & 255) / 256) + .4 * at(C, (x & 255) / 256, (y & 255) / 256);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const i = (y * s + x) * 4, dx = (h(x + 2, y) - h(x - 2, y)) * 1.6, dy = (h(x, y + 2) - h(x, y - 2)) * 1.6, l = 1 / Math.hypot(dx, dy, 1); im.data[i] = 127.5 - dx * l * 127.5; im.data[i + 1] = 127.5 - dy * l * 127.5; im.data[i + 2] = 127.5 + 127.5 * l; im.data[i + 3] = 255; }
    cx.putImageData(im, 0, 0); tex.waterN = finish(cv, false); }

  await step('tex', .85);
  /* foliage atlas: 2x2 cells. broad leaf, light leaf, conifer, grass + bark */
  {
    const s = small ? 512 : 1024, q = s / 2, cv = canvas(s), cx = cv.getContext('2d'), R = rng(5);
    const leafy = (ox, oy, n, len, wid, hue, sat, spread) => {
      cx.save(); cx.beginPath(); cx.rect(ox, oy, q, q); cx.clip();
      for (let i = 0; i < n; i++) {
        const k = i / n, a = R() * 6.283, d = Math.pow(R(), .62) * q * spread * (1 - .12 * k) * (.8 + .08 * Math.sin(a * 5 + 1) + .07 * Math.sin(a * 11 + 2) + .07 * R()), x = ox + q / 2 + Math.cos(a) * d, y = oy + q / 2 + Math.sin(a) * d, L = (13 + 23 * k + R() * 11);
        cx.fillStyle = `hsl(${hue + R() * 22 - 11} ${sat + R() * 14}% ${L}%)`; cx.save(); cx.translate(x, y); cx.rotate(R() * 6.283); cx.beginPath(); cx.ellipse(0, 0, len * q * (.7 + R() * .6), wid * q * (.7 + R() * .6), 0, 0, 6.283); cx.fill(); cx.restore();
      } cx.restore();
    };
    leafy(0, 0, small ? 1200 : 2300, .021, .0095, 88, 30, .47); leafy(q, 0, small ? 1200 : 2300, .018, .0078, 80, 26, .47); 
    cx.save(); cx.beginPath(); cx.rect(0, q, q, q); cx.clip(); cx.lineCap = 'round';
    for (let i = 0; i < 1500; i++) { const k = i / 1500, y = R(), x = (R() - .5) * (.86 - .2 * Math.abs(y - .5)); cx.strokeStyle = `hsl(${98 + R() * 20} ${26 + R() * 10}% ${11 + 20 * k + R() * 8}%)`; cx.lineWidth = q * .011; const X = q / 2 + x * q, Y = q + q * .04 + y * q * .92; cx.beginPath(); cx.moveTo(X, Y); cx.lineTo(X + (R() - .5) * q * .05, Y - q * (.03 + R() * .05)); cx.stroke(); } cx.restore();
    cx.save(); cx.beginPath(); cx.rect(q, q, q * .74, q); cx.clip(); cx.lineCap = 'round';
    for (let i = 0; i < 150; i++) { const x0 = q + q * (.1 + .54 * R()), h = q * (.35 + .6 * R()), l = (R() - .5) * q * .3; cx.strokeStyle = `hsl(${68 + R() * 22} ${22 + R() * 12}% ${28 + R() * 22}%)`; cx.lineWidth = q * (.007 + R() * .007); cx.beginPath(); cx.moveTo(x0, s); cx.quadraticCurveTo(x0 + l * .2, s - h * .6, x0 + l, s - h); cx.stroke(); } cx.restore();
    cx.fillStyle = '#6a5641'; cx.fillRect(q + q * .76, q, q * .24, q); for (let i = 0; i < 160; i++) { cx.strokeStyle = R() > .5 ? 'rgba(40,30,22,.5)' : 'rgba(150,130,104,.35)'; cx.lineWidth = 1 + R() * 3; const x = q + q * (.77 + R() * .22), y = q + R() * q; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + R() * 4 - 2, y + 20 + R() * 50); cx.stroke(); }
    /* keep the colour under transparent texels leafy, so edges do not go black */
    const im = cx.getImageData(0, 0, s, s), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 250) { const a = d[i + 3] / 255; d[i] = lerp(74, d[i], a); d[i + 1] = lerp(88, d[i + 1], a); d[i + 2] = lerp(48, d[i + 2], a); }
    const g = new THREE.DataTexture(new Uint8Array(d.buffer), s, s); g.flipY = false; g.colorSpace = THREE.SRGBColorSpace; g.generateMipmaps = true; g.minFilter = THREE.LinearMipmapLinearFilter; g.magFilter = THREE.LinearFilter; g.anisotropy = 4; g.needsUpdate = true; tex.leaf = g;
  }
  /* openings atlas, 4x4 cells: shops, doors and windows, plus the lamplight map used at night */
  {
    const n = 4, c = small ? 256 : 512, cv = canvas(c * n), g = cv.getContext('2d'), ev = canvas(c * n), e = ev.getContext('2d'), R = rng(77); e.fillStyle = '#000'; e.fillRect(0, 0, c * n, c * n);
    const cell = (i, fn) => { for (const k of [g, e]) { k.save(); k.beginPath(); k.rect(i % n * c, (i / n | 0) * c, c, c); k.clip(); k.translate(i % n * c, (i / n | 0) * c); k.scale(c / 100, c / 100); } fn(); g.restore(); e.restore(); };
    const rect = (x, y, w, h, f, k = g) => { k.fillStyle = f; k.fillRect(x, y, w, h); }, planks = (x, y, w, h, m, col) => { rect(x, y, w, h, col); for (let i = 0; i < m; i++) { rect(x + w * i / m, y, .7, h, 'rgba(20,12,6,.75)'); rect(x + w * i / m + .7, y, .6, h, 'rgba(255,220,170,.12)'); for (let j = 0; j < 5; j++) rect(x + w * (i + R()) / m, y + R() * h, .3, 8 + R() * 18, 'rgba(30,18,8,.3)'); } };
    const frame = (x, y, w, h, t, col) => { rect(x - t, y - t, w + 2 * t, t, col); rect(x - t, y, t, h, col); rect(x + w, y, t, h, col); rect(x - t, y - t, w + 2 * t, .7, 'rgba(255,240,215,.35)'); rect(x - t, y, w + 2 * t, 1.6, 'rgba(0,0,0,.45)'); };
    const glow = (x, y, w, h, a) => { const q = e.createRadialGradient(x + w / 2, y + h * .55, 1, x + w / 2, y + h * .55, Math.max(w, h) * .62); q.addColorStop(0, `rgba(255,176,84,${a})`); q.addColorStop(1, `rgba(150,62,14,${a * .4})`); rect(x, y, w, h, q, e); };
    const dark = (x, y, w, h) => { const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#0d0906'); q.addColorStop(.6, '#21170f'); q.addColorStop(1, '#3a2a1c'); rect(x, y, w, h, q); };
    const jar = (x, y, s, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - s * .5, y - s * .7, x - s * .5, y - s * 1.5, x - s * .14, y - s * 1.7); g.lineTo(x - s * .14, y - s * 2.1); g.lineTo(x + s * .14, y - s * 2.1); g.lineTo(x + s * .14, y - s * 1.7); g.bezierCurveTo(x + s * .5, y - s * 1.5, x + s * .5, y - s * .7, x, y); g.fill(); };
    for (let s = 0; s < 4; s++) cell(s, () => { /* open shops */
      frame(6, 8, 88, 92, 6, ['#5a3d26', '#6b4a2e', '#8c7a62', '#55402f'][s]); dark(6, 8, 88, 92); glow(6, 8, 88, 92, .85);
      for (let k = 0; k < 2; k++) { rect(12, 32 + k * 18, 76, 1.8, '#4b3421'); for (let i = 0; i < 9; i++) { const x = 16 + i * 8.6 + R() * 2; if (s === 0 || s === 3) jar(x, 32 + k * 18, 4 + R() * 1.6, ['#6b3a22', '#7a4c2c', '#59311d'][R() * 3 | 0]); else if (s === 1) rect(x - 3, 26 + k * 18, 6, 6, ['#6e2a20', '#816a2e', '#33506b', '#81796a'][R() * 4 | 0]); else { g.fillStyle = '#7c5c30'; g.beginPath(); g.ellipse(x, 29.5 + k * 18, 3.6, 2.4, 0, 0, 7); g.fill(); } } }
      rect(6, 74, 60, 26, ['#a8937a', '#8a3428', '#9c8a70', '#a37b3c'][s]); rect(6, 74, 60, 2.6, '#d2c5ae'); rect(6, 97, 60, 3, 'rgba(0,0,0,.35)'); if (s !== 1) for (let i = 0; i < 3; i++) { g.fillStyle = '#2a1c12'; g.beginPath(); g.ellipse(18 + i * 17, 75.4, 5, 1.1, 0, 0, 7); g.fill(); }
      if (s === 3) for (let i = 0; i < 3; i++) jar(73 + i * 8, 99, 9, '#8d5433');
    });
    cell(4, () => { frame(6, 8, 88, 92, 6, '#5c4129'); planks(6, 8, 88, 92, 9, '#6d4d31'); rect(6, 50, 88, 3, '#3b2817'); });
    cell(5, () => { frame(6, 8, 88, 92, 6, '#6b5139'); planks(6, 8, 62, 92, 6, '#7a5a3a'); dark(68, 8, 26, 92); glow(68, 8, 26, 92, .7); });
    cell(6, () => { frame(12, 9, 76, 91, 9, '#b9aa90'); planks(12, 9, 76, 91, 6, '#5e3b22'); rect(49.4, 9, 1.2, 91, '#1a0f08'); for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { g.fillStyle = '#c0954c'; g.beginPath(); g.arc(19 + x * 12.4, 20 + y * 22, 1.5, 0, 7); g.fill(); } });
    cell(7, () => { frame(14, 9, 72, 91, 8, '#7b6249'); planks(14, 9, 72, 91, 5, '#456052'); rect(14, 34, 72, 2.4, '#26342c'); rect(14, 72, 72, 2.4, '#26342c'); });
    cell(8, () => { /* great portal */ rect(4, 6, 14, 94, '#cfc3ab'); rect(82, 6, 14, 94, '#cfc3ab'); rect(0, 0, 100, 9, '#d9cdb6'); rect(0, 8, 100, 1.4, 'rgba(0,0,0,.4)'); for (const x of [7, 11, 85, 89]) rect(x, 14, 1, 80, 'rgba(90,75,55,.35)'); planks(18, 10, 64, 90, 6, '#4d2f1b'); rect(49.2, 10, 1.6, 90, '#140b05'); for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) { g.strokeStyle = '#a8803f'; g.lineWidth = 1; g.strokeRect(23 + x * 32, 15 + y * 21, 21, 16); } });
    cell(9, () => { frame(30, 14, 40, 72, 5, '#6a4b30'); dark(30, 14, 40, 72); glow(30, 14, 40, 72, 1); rect(49, 14, 2, 72, '#3b2817'); planks(3, 12, 24, 76, 3, '#7a3527'); planks(73, 12, 24, 76, 3, '#7a3527'); rect(24, 86, 52, 5, '#cbbda3'); });
    cell(10, () => { frame(20, 14, 60, 72, 6, '#5f452e'); planks(20, 14, 30, 72, 3, '#6f7a5c'); planks(50, 14, 30, 72, 3, '#6a7558'); rect(14, 86, 72, 5, '#cbbda3'); });
    cell(11, () => { frame(22, 22, 56, 50, 6, '#a69780'); dark(22, 22, 56, 50); glow(22, 22, 56, 50, .55); for (let i = 1; i < 5; i++) { rect(22 + i * 11.2 - .8, 22, 1.6, 50, '#2c2620'); } for (let i = 1; i < 4; i++) rect(22, 22 + i * 12.5 - .8, 56, 1.6, '#2c2620'); });
    const arch = (col, k = g) => { k.fillStyle = col; k.beginPath(); k.moveTo(18, 100); k.lineTo(18, 42); k.arc(50, 42, 32, Math.PI, 0); k.lineTo(82, 100); k.fill(); };
    cell(12, () => { g.fillStyle = '#b07a58'; g.beginPath(); g.moveTo(8, 100); g.lineTo(8, 42); g.arc(50, 42, 42, Math.PI, 0); g.lineTo(92, 100); g.fill(); for (let i = 0; i <= 16; i++) { g.save(); g.translate(50, 42); g.rotate(-Math.PI + i / 16 * Math.PI); rect(32, -.5, 10, 1, 'rgba(60,30,18,.6)'); g.restore(); } arch('#120c08'); arch('rgba(255,150,60,.42)', e); });
    cell(13, () => { frame(30, 16, 40, 68, 5, '#8a7a62'); planks(30, 16, 40, 68, 4, '#5d442d'); rect(24, 84, 52, 5, '#cbbda3'); });
    cell(14, () => { rect(0, 0, 100, 100, '#8d2f22'); rect(0, 0, 100, 5, '#2a1a14'); rect(0, 95, 100, 5, '#2a1a14'); for (let i = 0; i < 3; i++) { g.strokeStyle = '#d7b15a'; g.lineWidth = 1.2; g.strokeRect(6 + i * 32, 12, 26, 76); g.fillStyle = '#d8c59a'; g.beginPath(); g.arc(19 + i * 32, 48, 7, 0, 7); g.fill(); g.fillStyle = '#2d5e8a'; g.beginPath(); g.arc(19 + i * 32, 48, 4.4, 0, 7); g.fill(); } });
    cell(15, () => rect(0, 0, 100, 100, '#ffffff'));
    tex.open = finish(cv, true, false); tex.openE = finish(ev, true, false);
  }
  /* wall paint, damp, cracks and street litter: 4x4 cells with transparency. The inscriptions are old Pompeian sayings or invented here */
  {
    const n = 4, c = small ? 256 : 512, cv = canvas(c * n), g = cv.getContext('2d'), R = rng(314), cell = (i, fn) => { g.save(); g.beginPath(); g.rect(i % n * c, (i / n | 0) * c, c, c); g.clip(); g.translate(i % n * c, (i / n | 0) * c); g.scale(c / 100, c / 100); fn(); g.restore(); };
    const wear = (x, y, w, h, k) => { g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < k; i++) { g.fillStyle = `rgba(0,0,0,${.15 + R() * .5})`; g.beginPath(); g.ellipse(x + R() * w, y + R() * h, .3 + R() * 2.6, .2 + R() * 1.2, R() * 3, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over'; };
    const write = (lines, col, size, y0) => { g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((t, i) => { const z = size[i] || size[0]; g.save(); g.translate(50, y0 + i * 15); g.scale(.62, 1); g.font = `600 ${z}px Forum, "Palatino Linotype", Georgia, serif`; g.fillText(t, 0, 0, 150); g.restore(); }); wear(2, 28, 96, 44, 90); };
    const RED = 'rgba(134,36,24,.88)', BLK = 'rgba(34,26,22,.8)';
    cell(0, () => write(['SALVE', 'LVCRVM'], RED, [19, 15], 42)); cell(1, () => write(['C·VALERIVM·AED', 'O·V·F'], RED, [12, 13], 42)); cell(2, () => write(['VINVM·BONVM', 'A·I'], BLK, [14, 13], 43)); cell(3, () => write(['PISTOR', 'PANIS·ET·SAL'], RED, [16, 11], 42)); cell(4, () => write(['FELICITAS', 'HIC·HABITAT'], BLK, [15, 11], 42));
    cell(5, () => { g.strokeStyle = BLK; g.lineWidth = 1.1; g.lineCap = 'round'; g.beginPath(); g.moveTo(22, 58); g.quadraticCurveTo(50, 72, 78, 56); g.lineTo(22, 58); g.moveTo(50, 62); g.lineTo(50, 32); g.moveTo(34, 38); g.lineTo(66, 38); g.quadraticCurveTo(62, 48, 65, 55); g.lineTo(35, 55); g.quadraticCurveTo(38, 48, 34, 38); for (let i = 0; i < 5; i++) { g.moveTo(32 + i * 8, 63); g.lineTo(28 + i * 8, 70); } g.stroke(); wear(18, 30, 64, 42, 40); });
    cell(6, () => { g.strokeStyle = RED; g.fillStyle = RED; g.lineWidth = 1.3; g.lineCap = 'round'; for (const [x, s] of [[36, 1], [64, -1]]) { g.beginPath(); g.arc(x, 36, 3.2, 0, 7); g.fill(); g.beginPath(); g.moveTo(x, 40); g.lineTo(x, 54); g.lineTo(x - 5, 68); g.moveTo(x, 54); g.lineTo(x + 5, 68); g.moveTo(x, 44); g.lineTo(x + s * 11, 42); g.moveTo(x, 44); g.lineTo(x - s * 6, 50); g.moveTo(x + s * 11, 48); g.lineTo(x + s * 11, 34); g.stroke(); } wear(20, 30, 60, 40, 40); }); cell(7, () => write(['MARCELLVS', 'AMAT·PRIMAM'], BLK, [11, 10], 43));
    const blob = (x, y, rx, ry, col, k) => { for (let i = 0; i < k; i++) { const a = R() * 6.28, d = Math.sqrt(R()); g.fillStyle = col(1 - d); g.beginPath(); g.ellipse(x + Math.cos(a) * d * rx, y + Math.sin(a) * d * ry, 1 + R() * rx * .22, 1 + R() * ry * .2, R() * 3, 0, 7); g.fill(); } };
    for (const [i, rgb] of [[8, '52,44,32'], [9, '58,66,38'], [10, '40,30,22']]) cell(i, () => { for (let k = 0; k < 620; k++) { const x = R() * 100, h = R(); const y = 73 - h * h * 45 * (.55 + .45 * Math.sin(x * .13 + i)), e = Math.min(1, x / 12, (100 - x) / 12); g.fillStyle = `rgba(${rgb},${(.035 + .09 * (1 - h)) * e})`; g.beginPath(); g.ellipse(x, y, 2 + R() * 6, 1.5 + R() * 5, 0, 0, 7); g.fill(); } });
    cell(11, () => { for (let k = 0; k < 90; k++) { const x = 12 + R() * 76, l = 20 + R() * 74, w = .6 + R() * 3, q = g.createLinearGradient(0, 2, 0, 2 + l), e = Math.min(1, (x - 8) / 14, (92 - x) / 14); q.addColorStop(0, `rgba(48,40,30,${.17 * e})`); q.addColorStop(1, 'rgba(48,40,30,0)'); g.fillStyle = q; g.fillRect(x, 2, w, l); } }); cell(12, () => { g.lineCap = 'round'; for (let b = 0; b < 3; b++) { let x = 30 + R() * 40, y = 4; g.lineWidth = 1.1; while (y < 95) { const nx = x + (R() - .5) * 9, ny = y + 3 + R() * 6; g.strokeStyle = 'rgba(38,28,20,.62)'; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); if (R() < .3) { g.lineWidth = .5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - .5) * 26, y + R() * 12); g.stroke(); g.lineWidth = .9; } x = nx; y = ny; } } });
    cell(13, () => blob(50, 45, 38, 40, k => `rgba(30,24,20,${.045 * k + .01})`, 420)); cell(14, () => { g.lineCap = 'round'; for (let k = 0; k < 210; k++) { const a = R() * 6.28, d = Math.sqrt(R()) * 42, x = 50 + Math.cos(a) * d, y = 50 + Math.sin(a) * d, q = R() * 3.14, l = 3 + R() * 8; g.strokeStyle = `hsla(${38 + R() * 10},${38 + R() * 22}%,${34 + R() * 30}%,${.95 - d / 60})`; g.lineWidth = .35 + R() * .45; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l); g.stroke(); } }); cell(15, () => { blob(50, 50, 40, 34, k => `rgba(${58 + R() * 20 | 0},${42 + R() * 14 | 0},26,${.07 * k + .02})`, 520); for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(${40 + R() * 30 | 0},${28 + R() * 18 | 0},16,.8)`; g.beginPath(); g.ellipse(24 + R() * 52, 26 + R() * 48, .6 + R() * 2.2, .5 + R() * 1.4, R() * 3, 0, 7); g.fill(); } });
    const im = g.getImageData(0, 0, c * n, c * n), d = im.data; for (let i = 0; i < d.length; i += 4) if (!d[i + 3]) { d[i] = 70; d[i + 1] = 52; d[i + 2] = 36; } const t = new THREE.DataTexture(new Uint8Array(d.buffer), c * n, c * n); t.flipY = true; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; tex.decal = t;
  }
  /* mosaic and soft dot */
  { const s = 512, cv = canvas(s), g = cv.getContext('2d'), R = rng(9), t = 8; for (let y = 0; y < s; y += t) for (let x = 0; x < s; x += t) { const X = x / s, Y = y / s, d = Math.hypot(X - .5, Y - .5), b = Math.min(X, Y, 1 - X, 1 - Y); let k = 0; if (b < .035 || (b > .07 && b < .09)) k = 1; else if (b < .07) k = ((x + y) / t % 6 | 0) < 3 ? 1 : 0; else if (d < .33 && d > .3) k = 1; else if (d < .3) k = (Math.sin(Math.atan2(Y - .5, X - .5) * 8 + d * 34) > .2) ? 2 : 0; else k = (Math.floor(X * 8) + Math.floor(Y * 8)) % 2 ? 0 : (b > .12 && d > .36 ? 3 : 0); const c = [[226, 216, 194], [44, 42, 46], [150, 58, 42], [94, 108, 118]][k], j = .86 + R() * .22; g.fillStyle = `rgb(${c.map(v => v * j | 0)})`; g.fillRect(x, y, t - 1, t - 1); } tex.mosaic = finish(cv, true, false); }
  { const cv = canvas(64), g = cv.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.4, 'rgba(255,255,255,.4)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); tex.dot = finish(cv, false, false); }
  await step('tex', 1);
  return tex;
};
