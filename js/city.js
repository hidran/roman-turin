'use strict';
/* The town: an original model laid out from published survey data.
   Units are metres. x = east, z = south, y = up. The decumanus runs along z = 0. */
window.AT = window.AT || {};
{
  const { rng, clamp, lerp } = AT;
  /* ---------- plan ---------- */
  const P = AT.plan = { X: 385, Z: 355, cols: 9, rows: 8, cardo: 5, dec: 4, wallH: 7.2, wallT: 2.3, xs: [], zs: [], cut: { x: 284, z: -251 } };
  for (let i = 0; i <= 9; i++) P.xs.push(-365 + i * 730 / 9);
  for (let i = 0; i <= 8; i++) P.zs.push(-335 + i * 670 / 8);
  P.cx = P.xs[P.cardo];
  P.halfX = i => i === 0 || i === 9 ? 0 : i === P.cardo ? 7 : 3.4;   /* half width of the street on each grid line */
  P.halfZ = i => i === 0 || i === 8 ? 0 : i === P.dec ? 7 : 3.4;
  P.block = (c, r) => ({ x0: P.xs[c] + P.halfX(c), x1: P.xs[c + 1] - P.halfX(c + 1), z0: P.zs[r] + P.halfZ(r), z1: P.zs[r + 1] - P.halfZ(r + 1) });

  /* ---------- geometry buffer ---------- */
  class Geo {
    constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.m = null; }
    v(x, y, z, nx, ny, nz, u, v, c) {
      const m = this.m; if (m) { const X = x * m[0] + z * m[1] + m[2], Z = x * m[3] + z * m[4] + m[5], NX = nx * m[0] + nz * m[1], NZ = nx * m[3] + nz * m[4]; x = X; z = Z; y += m[6]; nx = NX; nz = NZ; }
      this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c[0], c[1], c[2]);
    }
    /* a b c d counter-clockwise from the front; uv given per corner */
    quad(a, b, c, d, uv, col, col2) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; const e = col2 || col;
      this.v(...a, nx, ny, nz, uv[0], uv[1], col); this.v(...b, nx, ny, nz, uv[2], uv[3], col); this.v(...c, nx, ny, nz, uv[4], uv[5], e);
      this.v(...a, nx, ny, nz, uv[0], uv[1], col); this.v(...c, nx, ny, nz, uv[4], uv[5], e); this.v(...d, nx, ny, nz, uv[6], uv[7], e);
    }
    tri(a, b, c, uv, col) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l; this.v(...a, nx, ny, nz, uv[0], uv[1], col); this.v(...b, nx, ny, nz, uv[2], uv[3], col); this.v(...c, nx, ny, nz, uv[4], uv[5], col);
    }
    /* vertical wall from (x0,z0) to (x1,z1), front on the left hand side when walking along it is outside: normal = (dz,-dx) */
    wall(x0, z0, x1, z1, y0, y1, s, col, u0 = 0) { const L = Math.hypot(x1 - x0, z1 - z0); this.quad([x1, y0, z1], [x0, y0, z0], [x0, y1, z0], [x1, y1, z1], [(u0 + L) / s, y0 / s, u0 / s, y0 / s, u0 / s, y1 / s, (u0 + L) / s, y1 / s], col); }
    flat(x0, z0, x1, z1, y, s, col) { this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [x0 / s, -z1 / s, x1 / s, -z1 / s, x1 / s, -z0 / s, x0 / s, -z0 / s], col); }
    box(x0, z0, x1, z1, y0, y1, s, col, top = true) { this.wall(x0, z0, x1, z0, y0, y1, s, col); this.wall(x1, z0, x1, z1, y0, y1, s, col); this.wall(x1, z1, x0, z1, y0, y1, s, col); this.wall(x0, z1, x0, z0, y0, y1, s, col); if (top) this.flat(x0, z0, x1, z1, y1, s, col); }
    /* prism with n sides; r1 top radius */
    drum(x, z, r0, r1, y0, y1, n, s, col, cap = true, rot = 0) {
      const from = this.n.length, soft = n > 7 && n !== 8 || this.soft, slopeN = (r0 - r1) / ((y1 - y0) || 1), per = 2 * Math.PI * r0; for (let i = 0; i < n; i++) {
        const a = rot + i / n * 6.28318, b = rot + (i + 1) / n * 6.28318, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), ua = i / n * per / s, ub = (i + 1) / n * per / s;
        this.quad([x + cb * r0, y0, z + sb * r0], [x + ca * r0, y0, z + sa * r0], [x + ca * r1, y1, z + sa * r1], [x + cb * r1, y1, z + sb * r1], [ub, y0 / s, ua, y0 / s, ua, y1 / s, ub, y1 / s], col);
        if (soft && !this.m && n !== 16) { const k = this.n.length - 18, l = 1 / Math.hypot(1, slopeN); [b, a, a, b, a, b].forEach((t, q) => { this.n[k + q * 3] = Math.cos(t) * l; this.n[k + q * 3 + 1] = slopeN * l; this.n[k + q * 3 + 2] = Math.sin(t) * l; }); }
        if (cap && r1 > .01) this.tri([x, y1, z], [x + cb * r1, y1, z + sb * r1], [x + ca * r1, y1, z + sa * r1], [x / s, z / s, (x + cb * r1) / s, (z + sb * r1) / s, (x + ca * r1) / s, (z + sa * r1) / s], col);
      }
    }
    /* merge a three geometry through a Matrix4; uv in local metres / s */
    add(g, M, s, col, V) {
      const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, n = q.attributes.normal, u = q.attributes.uv, N = new AT.THREE.Matrix3().getNormalMatrix(M);
      for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(M); const x = V.x, y = V.y, z = V.z; V.fromBufferAttribute(n, i).applyMatrix3(N).normalize(); this.v(x, y, z, V.x, V.y, V.z, u.getX(i) / s, u.getY(i) / s, col); }
    }
    build(THREE) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); this.p = this.n = this.u = this.c = null; g.computeBoundingSphere(); return g; }
  }
  AT.Geo = Geo;
  const hex = h => { const c = parseInt(h.slice(1), 16), f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return [f(c >> 16), f(c >> 8 & 255), f(c & 255)]; };
  AT.hex = hex;
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

  /* ---------- roof heights used so the bird does not fly through walls ---------- */
  const HM = AT.heights = { x0: -420, z0: -390, w: 840, h: 990, d: null };
  HM.d = new Float32Array(HM.w * HM.h);
  const block = (x0, z0, x1, z1, h) => { const a = Math.max(0, Math.floor(x0 - HM.x0)), b = Math.min(HM.w - 1, Math.ceil(x1 - HM.x0) - 1), c = Math.max(0, Math.floor(z0 - HM.z0)), d = Math.min(HM.h - 1, Math.ceil(z1 - HM.z0) - 1); for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) { const i = z * HM.w + x; if (HM.d[i] < h) HM.d[i] = h; } };
  AT.solid = (x, z) => { const i = Math.floor(x - HM.x0), j = Math.floor(z - HM.z0); return i < 0 || j < 0 || i >= HM.w || j >= HM.h ? 0 : HM.d[j * HM.w + i]; };

  const PLASTER = ['#efe3cb', '#ead8b8', '#f2ead9', '#e2c79a', '#e8cdb0', '#ddd2bd', '#e9dcc4', '#d9b98c', '#e6d6c0', '#f0e6d2'].map(hex), DADO = ['#8a3324', '#7a2f25', '#5a4a3c', '#9a7440', '#6d6256', '#93412e'].map(hex);
  const ROOF = ['#efe6da', '#dccfc0', '#eeddc6', '#cdbfb0', '#f3e9d8', '#bfb0a0', '#e9d0b4'].map(hex), WHITE = [1, 1, 1], STONE = hex('#f1e9d8'), WOOD = hex('#bda78c'), DARKWOOD = hex('#7d6853'), CLOTH = ['#b5442f', '#d9c49a', '#c98d3a', '#5b7a86', '#e3d8bf', '#8f3a2c'].map(hex);

  AT.buildCity = async (THREE, step) => {
    AT.THREE = THREE; const R = rng(1861), V = new THREE.Vector3(), pick = a => a[R() * a.length | 0], out = { cols: [], trees: [], people: [], torches: [], smoke: [], fountains: [] };
    const chunks = {}; /* geometry by zone and material, so that the camera can skip what it does not see */
    const G = (mat, x, z) => { const k = mat + '|' + Math.floor((x + 400) / 165) + '|' + Math.floor((z + 400) / 170); return chunks[k] || (chunks[k] = new Geo()); };
    let B = null; /* buffers of the zone being built */
    const zone = (x, z) => { B = {}; for (const m of ['plaster', 'roof', 'brick', 'cobble', 'stone', 'wood', 'open', 'dirt', 'slabs', 'cloth', 'water', 'mosaic', 'green']) Object.defineProperty(B, m, { configurable: true, get() { const g = G(m, x, z); Object.defineProperty(B, m, { value: g }); return g; } }); };
    const column = (x, z, y, h, r, kind = 0) => out.cols.push([x, y, z, h, r, kind]);
    const tree = (type, x, z, s = 1, y = .25) => out.trees.push([type, x, y, z, s]);

    /* opening from the atlas, w x h metres, on a facade: base point, direction along the wall, normal */
    const opening = (cell, x, z, dx, dz, y, w, h, off = .045, g = B.open) => {
      const nx = dz, nz = -dx, cx = cell % 4, cy = cell / 4 | 0, e = .004, u0 = cx / 4 + e, u1 = (cx + 1) / 4 - e, v1 = 1 - cy / 4 - e, v0 = 1 - (cy + 1) / 4 + e, X = x + nx * off, Z = z + nz * off, hw = w / 2;
      g.quad([X + dx * hw, y, Z + dz * hw], [X - dx * hw, y, Z - dz * hw], [X - dx * hw, y + h, Z - dz * hw], [X + dx * hw, y + h, Z + dz * hw], [u1, v0, u0, v0, u0, v1, u1, v1], WHITE);
    };
    const tint = c => { const k = .9 + R() * .16; return [c[0] * k, c[1] * k, c[2] * k]; };
    /* ---- roofs ---- */
    const RS = 3.6, EAVE = .55, TH = .16;
    const slope = (a, b, c, d, col) => { /* a,b eave; c,d upper edge */
      const L = Math.hypot(b[0] - a[0], b[2] - a[2]), ex = (b[0] - a[0]) / L, ez = (b[2] - a[2]) / L, at = p => [((p[0] - a[0]) * ex + (p[2] - a[2]) * ez) / RS + (a[0] + a[2]) * .13, Math.hypot((p[0] - a[0]) - ((p[0] - a[0]) * ex + (p[2] - a[2]) * ez) * ex, p[1] - a[1], (p[2] - a[2]) - ((p[0] - a[0]) * ex + (p[2] - a[2]) * ez) * ez) / RS];
      B.roof.quad(a, b, c, d, [...at(a), ...at(b), ...at(c), ...at(d)], col);
      B.wood.quad([a[0], a[1] - TH, a[2]], [b[0], b[1] - TH, b[2]], b, a, [0, 0, L / 2, 0, L / 2, .08, 0, .08], DARKWOOD);
      B.wood.quad([b[0], b[1] - TH, b[2]], [a[0], a[1] - TH, a[2]], [d[0], d[1] - TH, d[2]], [c[0], c[1] - TH, c[2]], [0, 0, L / 2, 0, L / 2, 1, 0, 1], WOOD);
    };
    const ridge = (x0, y0, z0, x1, y1, z1, col) => { /* ridge tiles */
      const L = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / L * .17, nz = (x1 - x0) / L * .17, h = .13, c = mul(col, .92), k = Math.hypot(L, y1 - y0) / RS;
      B.roof.quad([x0 + nx, y0 - .06, z0 + nz], [x1 + nx, y1 - .06, z1 + nz], [x1, y1 + h, z1], [x0, y0 + h, z0], [0, 0, k, 0, k, .06, 0, .06], c); B.roof.quad([x1 - nx, y1 - .06, z1 - nz], [x0 - nx, y0 - .06, z0 - nz], [x0, y0 + h, z0], [x1, y1 + h, z1], [0, 0, k, 0, k, .06, 0, .06], c);
    };
    const gable = (x0, z0, x1, z1, y, pitch, wallCol, col) => {
      const alongX = x1 - x0 >= z1 - z0, w = (alongX ? z1 - z0 : x1 - x0) / 2, top = y + w * pitch, e = EAVE, d = e * pitch, m = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
      if (alongX) { const a = x0 - .25, b = x1 + .25; slope([a, y - d, z1 + e], [b, y - d, z1 + e], [b, top, m], [a, top, m], col); slope([b, y - d, z0 - e], [a, y - d, z0 - e], [a, top, m], [b, top, m], col); ridge(a, top, m, b, top, m, col);
        B.plaster.tri([x1, y, z1], [x1, y, z0], [x1, top, m], [z1 / 5, y / 5, z0 / 5, y / 5, m / 5, top / 5], wallCol); B.plaster.tri([x0, y, z0], [x0, y, z1], [x0, top, m], [z0 / 5, y / 5, z1 / 5, y / 5, m / 5, top / 5], wallCol);
      } else { const a = z0 - .25, b = z1 + .25; slope([x0 - e, y - d, a], [x0 - e, y - d, b], [m, top, b], [m, top, a], col); slope([x1 + e, y - d, b], [x1 + e, y - d, a], [m, top, a], [m, top, b], col); ridge(m, top, a, m, top, b, col);
        B.plaster.tri([x0, y, z1], [x1, y, z1], [m, top, z1], [x0 / 5, y / 5, x1 / 5, y / 5, m / 5, top / 5], wallCol); B.plaster.tri([x1, y, z0], [x0, y, z0], [m, top, z0], [x1 / 5, y / 5, x0 / 5, y / 5, m / 5, top / 5], wallCol);
      } return top;
    };
    const hip = (x0, z0, x1, z1, y, pitch, col) => {
      const e = EAVE, d = e * pitch, w = Math.min(x1 - x0, z1 - z0) / 2, top = y + w * pitch, a = [x0 - e, y - d, z0 - e], b = [x1 + e, y - d, z0 - e], c = [x1 + e, y - d, z1 + e], f = [x0 - e, y - d, z1 + e];
      let p, q; if (x1 - x0 >= z1 - z0) { p = [x0 + w, top, (z0 + z1) / 2]; q = [x1 - w + .01, top, p[2]]; slope(f, c, q, p, col); slope(b, a, p, q, col); slope(c, b, q, q, col); slope(a, f, p, p, col); } else { p = [(x0 + x1) / 2, top, z0 + w]; q = [p[0], top, z1 - w + .01]; slope(a, f, q, p, col); slope(c, b, p, q, col); slope(b, a, p, p, col); slope(f, c, q, q, col); }
      ridge(...p, ...q, col); ridge(...a, ...p, col); ridge(...b, ...(x1 - x0 >= z1 - z0 ? q : p), col); ridge(...c, ...q, col); ridge(...f, ...(x1 - x0 >= z1 - z0 ? p : q), col); return top;
    };
    /* continuous roof around a court. inward = compluvium, else double pitch */
    const ring = (o, i, y, pitch, col, inward) => {
      const e = EAVE, w = Math.min(i.x0 - o.x0, i.z0 - o.z0), C = (r, g, h) => [[r.x0 - g, h, r.z0 - g], [r.x1 + g, h, r.z0 - g], [r.x1 + g, h, r.z1 + g], [r.x0 - g, h, r.z1 + g]];
      const inner = C(i, -.7, inward ? y - .7 * pitch : y - .7 * pitch), ins = (o0, a, h) => { const s = { x0: lerp(o.x0, i.x0, a), x1: lerp(o.x1, i.x1, a), z0: lerp(o.z0, i.z0, a), z1: lerp(o.z1, i.z1, a) }; return C(s, 0, h); };
      const top = y + w * (inward ? .92 : .5) * pitch, rid = ins(0, inward ? .08 : .5, top), eave = C(o, e, y - e * pitch);
      for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; slope(inner[k], inner[n], rid[n], rid[k], col); if (inward) slope(C(o, .12, top - .25)[n], C(o, .12, top - .25)[k], rid[k], rid[n], col); else slope(eave[n], eave[k], rid[k], rid[n], col); ridge(...rid[k], ...rid[n], col); if (!inward) ridge(...eave[k], ...rid[k], col); }
      return top;
    };
    /* ---- walls with painted dado ---- */
    const wallP = (x0, z0, x1, z1, y0, y1, col, dado, dh = 1.35) => { if (dado) { B.plaster.wall(x0, z0, x1, z1, y0, y0 + dh, 5, dado, x0 + z0); B.plaster.wall(x0, z0, x1, z1, y0 + dh, y1, 5, col, x0 + z0); } else B.plaster.wall(x0, z0, x1, z1, y0, y1, 5, col, x0 + z0); };
    /* street facade: shops and doors below, windows above */
    const facade = (x0, z0, x1, z1, y0, h, busy, door) => {
      const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L, nx = dz, nz = -dx, n = Math.max(1, Math.round(L / 3.7)), s = L / n, two = h > 6.2, dn = door ? R() * n | 0 : -1;
      for (let i = 0; i < n; i++) {
        const t = (i + .5) * s, X = x0 + dx * t, Z = z0 + dz * t; if (L < 2) return;
        if (i === dn) { const big = R() < .4; opening(big ? 8 : 6 + (R() * 2 | 0), X, Z, dx, dz, y0, big ? 2.3 : 1.45, big ? 3.1 : 2.4); if (R() < .5) out.torches.push([X + nx * .3 + dx, y0 + 2.6, Z + nz * .3 + dz]); }
        else if (R() < busy && s > 3) {
          const open = R() < .72; opening(open ? R() * 4 | 0 : 4 + (R() * 2 | 0), X, Z, dx, dz, y0, Math.min(s - .5, 3), 2.75);
          if (open && R() < .55) { const c = tint(pick(CLOTH)), w = Math.min(s - .3, 3.2) / 2, d = 1.7; const q = (a, y, o) => [X + dx * a + nx * o, y, Z + dz * a + nz * o]; B.cloth.quad(q(-w, y0 + 2.55, d), q(w, y0 + 2.55, d), q(w, y0 + 3.1, .05), q(-w, y0 + 3.1, .05), [0, 0, 1, 0, 1, 1, 0, 1].map(v => v * w), c); for (const a of [-w, w]) B.wood.drum(X + dx * a + nx * d, Z + dz * a + nz * d, .045, .045, y0, y0 + 2.55, 5, 2, WOOD, false); }
        } else if (R() < .5) opening(11, X, Z, dx, dz, y0 + 1.7, 1, .95);
        if (two && R() < .8) { const o = R(); opening(o < .5 ? 9 : o < .8 ? 10 : 13, X, Z, dx, dz, y0 + 4.05, 1.55, 1.7); }
        if (h > 9 && R() < .75) opening(R() < .6 ? 9 : 10, X, Z, dx, dz, y0 + 7, 1.45, 1.6);
      }
      if (two && L > 8 && R() < .24) { /* timber balcony */
        const a = L * .5 - 2.6, b = L * .5 + 2.6, y = y0 + 3.55, d = 1.15, q = (t, o) => [x0 + dx * t + nx * o, z0 + dz * t + nz * o], [ax, az] = q(a, 0), [bx, bz] = q(b, 0), [cx, cz] = q(b, d), [ex, ez] = q(a, d);
        B.wood.quad([ex, y, ez], [cx, y, cz], [bx, y, bz], [ax, y, az], [0, 0, 2.6, 0, 2.6, .6, 0, .6], WOOD); B.wood.quad([ax, y - .15, az], [bx, y - .15, bz], [cx, y - .15, cz], [ex, y - .15, ez], [0, 0, 2.6, 0, 2.6, .6, 0, .6], DARKWOOD);
        const rail = (p, r, u, w) => { B.wood.quad([p, y - .15, r], [u, y - .15, w], [u, y + .95, w], [p, y + .95, r], [0, 0, 1, 0, 1, .55, 0, .55], WOOD); B.wood.quad([u, y - .15, w], [p, y - .15, r], [p, y + .95, r], [u, y + .95, w], [0, 0, 1, 0, 1, .55, 0, .55], WOOD); }; rail(ex, ez, cx, cz); rail(ax, az, ex, ez); rail(cx, cz, bx, bz);
      }
    };
    const HB = .25; /* pavement height */
    /* simple house filling a rectangle. st = which sides face a street: N E S W */
    const house = (x0, z0, x1, z1, h, st, busy, kind) => {
      const col = tint(pick(PLASTER)), dado = R() < .62 ? tint(pick(DADO)) : null, roof = tint(pick(ROOF)), y0 = HB, y1 = HB + h, sides = [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]; let door = true;
      sides.forEach((s, k) => { wallP(...s, y0, y1, col, st[k] ? dado : null); if (st[k]) { facade(...s, y0, h, busy, door); door = false; } });
      const t = kind === 'hip' ? hip(x0, z0, x1, z1, y1, .4, roof) : gable(x0, z0, x1, z1, y1, .38, col, roof); block(x0, z0, x1, z1, (y1 + t) / 2 + .6); return t;
    };
    /* house around a court */
    const court = (x0, z0, x1, z1, h, st, busy, o = {}) => {
      const col = tint(pick(PLASTER)), dado = tint(pick(DADO)), roof = tint(pick(ROOF)), w = o.w || clamp(Math.min(x1 - x0, z1 - z0) * .29, 4.6, 7), i = { x0: x0 + w, z0: z0 + w, x1: x1 - w, z1: z1 - w }, y0 = HB, y1 = HB + h, ow = [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]], iw = [[i.x1, i.z0, i.x0, i.z0], [i.x1, i.z1, i.x1, i.z0], [i.x0, i.z1, i.x1, i.z1], [i.x0, i.z0, i.x0, i.z1]];
      let door = true; const inward = o.inward, top = inward ? y1 + w * .38 * .92 - .25 : y1; ow.forEach((s, k) => { wallP(...s, y0, top, col, st[k] ? dado : null); if (st[k]) { facade(...s, y0, h, busy, door); door = false; } });
      ring({ x0, z0, x1, z1 }, i, y1, inward ? .38 : .4, roof, inward);
      const iwC = tint(pick(PLASTER)); iw.forEach(s => { wallP(...s, y0, y1, iwC, dado, 1.1); const L = Math.hypot(s[2] - s[0], s[3] - s[1]), dx = (s[2] - s[0]) / L, dz = (s[3] - s[1]) / L, n = Math.max(1, Math.round(L / 3.2)); for (let k = 0; k < n; k++) { const t = (k + .5) * L / n, X = s[0] + dx * t, Z = s[1] + dz * t; if (R() < .6) opening(R() < .5 ? 7 : 6, X, Z, dx, dz, y0, 1.15, 2.2); if (h > 6 && R() < .7) opening(9 + (R() * 2 | 0), X, Z, dx, dz, y0 + 3.9, 1.3, 1.45); } });
      const cw = i.x1 - i.x0, cd = i.z1 - i.z0, mx = (i.x0 + i.x1) / 2, mz = (i.z0 + i.z1) / 2;
      if (cw > 8 && cd > 8 || o.garden) { /* peristyle garden */
        B.mosaic.flat(i.x0, i.z0, i.x1, i.z1, y0 + .02, 2.4, WHITE); const g = 2.2; B.green.flat(i.x0 + g, i.z0 + g, i.x1 - g, i.z1 - g, y0 + .06, 4, hex('#76874a'));
        const nx = Math.max(2, Math.round((cw - 2 * g) / 2.6)), nz = Math.max(2, Math.round((cd - 2 * g) / 2.6)), ch = Math.min(3.1, h - .9);
        for (let k = 0; k <= nx; k++) for (const Z of [i.z0 + g, i.z1 - g]) column(lerp(i.x0 + g, i.x1 - g, k / nx), Z, y0, ch, .2, R() < 0 ? 1 : 2); for (let k = 1; k < nz; k++) for (const X of [i.x0 + g, i.x1 - g]) column(X, lerp(i.z0 + g, i.z1 - g, k / nz), y0, ch, .2, 2);
        const a = { x0: i.x0, z0: i.z0, x1: i.x1, z1: i.z1 }, b = { x0: i.x0 + g, z0: i.z0 + g, x1: i.x1 - g, z1: i.z1 - g }, yl = y0 + ch + .35, yh = yl + .8, A = [[a.x0, yh, a.z0], [a.x1, yh, a.z0], [a.x1, yh, a.z1], [a.x0, yh, a.z1]], D = [[b.x0 + .4, yl, b.z0 + .4], [b.x1 - .4, yl, b.z0 + .4], [b.x1 - .4, yl, b.z1 - .4], [b.x0 + .4, yl, b.z1 - .4]]; for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; slope(D[k], D[n], A[n], A[k], roof); }
        for (const [p, q, r, s] of [[b.x0 - .2, b.z0 - .2, b.x1 + .2, b.z0 + .2], [b.x0 - .2, b.z1 - .2, b.x1 + .2, b.z1 + .2], [b.x0 - .2, b.z0 + .2, b.x0 + .2, b.z1 - .2], [b.x1 - .2, b.z0 + .2, b.x1 + .2, b.z1 - .2]]) { B.stone.box(p, q, r, s, y0 + ch, y0 + ch + .3, 3, STONE); B.stone.flat(p, q, r, s, y0 + ch + .3, 3, STONE); }
        const pw = Math.min(cw, cd) * .14; B.stone.box(mx - pw - .3, mz - pw * 1.8 - .3, mx + pw + .3, mz + pw * 1.8 + .3, y0, y0 + .4, 3, STONE); B.water.flat(mx - pw, mz - pw * 1.8, mx + pw, mz + pw * 1.8, y0 + .42, 4, WHITE);
        for (let k = 0; k < 7; k++) { const X = lerp(b.x0 + 1, b.x1 - 1, R()), Z = lerp(b.z0 + 1, b.z1 - 1, R()); if (Math.abs(X - mx) > pw + 1 || Math.abs(Z - mz) > pw * 1.8 + 1) tree(R() < .3 ? 'fruit' : 'bush', X, Z, .5 + R() * .4); } if (cw > 12) { tree('cypress', b.x0 + 1.4, b.z0 + 1.4, .55); tree('cypress', b.x1 - 1.4, b.z1 - 1.4, .55); }
      } else if (inward) { B.mosaic.flat(i.x0, i.z0, i.x1, i.z1, y0 + .02, 2.4, WHITE); const p = Math.min(cw, cd) * .27; B.stone.box(mx - p - .3, mz - p - .3, mx + p + .3, mz + p + .3, y0, y0 + .2, 3, STONE); B.water.flat(mx - p, mz - p, mx + p, mz + p, y0 + .22, 4, WHITE); }
      else { B.dirt.flat(i.x0, i.z0, i.x1, i.z1, y0 + .02, 3, hex('#e2d3b6')); if (R() < .6) tree(R() < .5 ? 'fruit' : 'oak', mx + R() - .5, mz + R() - .5, .55 + R() * .15); B.stone.drum(i.x0 + 1.4, i.z0 + 1.4, .6, .6, y0, y0 + .8, 10, 3, STONE); }
      block(x0, z0, x1, i.z0, y1 + 1.6); block(x0, i.z1, x1, z1, y1 + 1.6); block(x0, z0, i.x0, z1, y1 + 1.6); block(i.x1, z0, x1, z1, y1 + 1.6);
    };
    const garden = (x0, z0, x1, z1) => {
      B.green.flat(x0, z0, x1, z1, HB + .02, 4, tint(hex('#7d8a4c'))); const n = Math.round((x1 - x0) * (z1 - z0) / 75); const beds = R() < .5;
      if (beds) for (let z = z0 + 1.2; z < z1 - 1.6; z += 2.2) { B.dirt.box(x0 + 1, z, x1 - 1, z + 1.2, HB, HB + .14, 3, hex('#8a6a48')); for (let x = x0 + 1.6; x < x1 - 1.6; x += 1.5) if (R() < .5) tree('bush', x, z + .6, .22 + R() * .14, HB); }
      for (let i = 0; i < (beds ? Math.min(2, n) : n); i++) tree(R() < .55 ? 'fruit' : R() < .6 ? 'oak' : 'cypress', lerp(x0 + 2, x1 - 2, R()), lerp(z0 + 2, z1 - 2, R()), .5 + R() * .25);
      const c = tint(hex('#d8c9ac')); for (const s of [[x0, z0, x1, z0 + .35], [x0, z1 - .35, x1, z1], [x0, z0, x0 + .35, z1], [x1 - .35, z0, x1, z1]]) B.plaster.box(...s, HB, HB + 2, 5, c);
    };
    /* split a block into lots and build on each */
    const fill = (x0, z0, x1, z1, S, dens) => {
      const lots = [], split = (a, b, c, d) => {
        const w = c - a, h = d - b, m = Math.max(w, h); if (m > 27 || (m > 17 && R() < .5) || (m > 12 && w * h > 330 && R() < .55)) { const t = lerp(.36, .64, R()); if (w > h) { const x = lerp(a, c, t); split(a, b, x, d); split(x, b, c, d); } else { const z = lerp(b, d, t); split(a, b, c, z); split(a, z, c, d); } } else lots.push([a, b, c, d]);
      }; split(x0, z0, x1, z1);
      const e = .01; for (const [a, b, c, d] of lots) {
        const st = [Math.abs(b - S.z0) < e, Math.abs(c - S.x1) < e, Math.abs(d - S.z1) < e, Math.abs(a - S.x0) < e], street = st.some(Boolean), w = c - a, h = d - b, m = Math.min(w, h), M = Math.max(w, h), r = R();
        if (!street && r < .58) { garden(a, b, c, d); continue; }
        const H = r < .2 + dens * .1 ? 3.9 + R() * .8 : r < .93 - dens * .12 ? 6.8 + R() * 1.1 : 9.6 + R() * .8, busy = .28 + dens * .5;
        if (m > 14.5) court(a, b, c, d, H > 9 ? 7.4 : H, st, busy, { inward: H < 5 && R() < .7 });
        else if (m > 8.5 && M > 15 && R() < .6) { /* front house with a yard behind */
          if (w > h) { const f = st[3] ? a + w * .58 : c - w * .58; if (st[3]) { house(a, b, f, d, H, st, busy, 'gable'); yard(f, b, c, d, [st[0], st[1], st[2], 0]); } else { house(f, b, c, d, H, st, busy, 'gable'); yard(a, b, f, d, [st[0], 0, st[2], st[3]]); } }
          else { const f = st[0] ? b + h * .58 : d - h * .58; if (st[0]) { house(a, b, c, f, H, st, busy, 'gable'); yard(a, f, c, d, [0, st[1], st[2], st[3]]); } else { house(a, f, c, d, H, st, busy, 'gable'); yard(a, b, c, f, [st[0], st[1], 0, st[3]]); } }
        } else house(a, b, c, d, H, st, busy, R() < .35 ? 'hip' : 'gable');
      }
    };
    const yard = (x0, z0, x1, z1, st) => { B.dirt.flat(x0, z0, x1, z1, HB + .02, 3, hex('#dccaa8')); const c = tint(hex('#dccdb0')); if (st[0]) B.plaster.box(x0, z0, x1, z0 + .35, HB, HB + 2.3, 5, c); if (st[2]) B.plaster.box(x0, z1 - .35, x1, z1, HB, HB + 2.3, 5, c); if (st[3]) B.plaster.box(x0, z0, x0 + .35, z1, HB, HB + 2.3, 5, c); if (st[1]) B.plaster.box(x1 - .35, z0, x1, z1, HB, HB + 2.3, 5, c); const w = x1 - x0, d = z1 - z0; if (w > 5 && d > 5) { if (R() < .6) house(x0 + .4, z0 + .4, x0 + w * .5, z0 + d * .5, 2.7, [0, 0, 0, 0], 0, 'gable'); if (R() < .7) tree(R() < .6 ? 'fruit' : 'oak', x0 + w * .74, z0 + d * .72, .5 + R() * .2); } };
    const podium = (b, e, g = B.stone) => { const c = hex('#b9b0a2'); g.box(b.x0 - e, b.z0 - e, b.x1 + e, b.z1 + e, 0, HB, 3, c, false); B.dirt.flat(b.x0 - e, b.z0 - e, b.x1 + e, b.z1 + e, HB, 3, hex('#d8cbb4')); for (const s of [[b.x0 - e, b.z0 - e, b.x1 + e, b.z0 - e + .35], [b.x0 - e, b.z1 + e - .35, b.x1 + e, b.z1 + e], [b.x0 - e, b.z0 - e, b.x0 - e + .35, b.z1 + e], [b.x1 + e - .35, b.z0 - e, b.x1 + e, b.z1 + e]]) g.flat(...s, HB + .012, 3, c); };
    /* covered walk in front of a facade, on the two main streets */
    const portico = (x0, z0, x1, z1, y0, d) => { const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L, nx = dz, nz = -dx, n = Math.round(L / 3.2), q = (t, o, y) => [x0 + dx * t + nx * o, y, z0 + dz * t + nz * o]; for (let i = 0; i <= n; i++) { const p = q(i * L / n, d, 0); column(p[0], p[2], y0, 3.1, .22, 0); } slope(q(-.3, d + .45, y0 + 3.4), q(L + .3, d + .45, y0 + 3.4), q(L + .3, .05, y0 + 4.35), q(-.3, .05, y0 + 4.35), tint(pick(ROOF))); const a = q(0, d - .18, 0), b = q(L, d + .18, 0); B.wood.box(Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2]), y0 + 3.1, y0 + 3.36, 2, WOOD); };

    /* ---------- monuments helpers ---------- */
    const shapeWall = (w, h, holes) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath(); for (const [cx, y, hw, hh, arch] of holes) { const p = new THREE.Path(), a = cx - hw / 2, b = cx + hw / 2; p.moveTo(a, y); if (arch) { p.lineTo(a, y + hh - hw / 2); p.absarc(cx, y + hh - hw / 2, hw / 2, Math.PI, 0, true); p.lineTo(b, y); } else { p.lineTo(a, y + hh); p.lineTo(b, y + hh); p.lineTo(b, y); } p.closePath(); s.holes.push(p); } return s; };
    const extr = (s, t, seg = 7) => new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: seg });
    const mat4 = (x, y, z, r = 0) => new THREE.Matrix4().makeRotationY(r).setPosition(x, y, z);
    const local = (x, z, r, y = 0) => { const c = Math.cos(r), s = Math.sin(r); return [c, s, x, -s, c, z, y]; };
    const withM = (m, fn) => { const seen = new Set(), orig = B; const px = new Proxy(orig, { get(t, k) { const g = t[k]; if (g instanceof Geo && !seen.has(g)) { seen.add(g); g.m = m; } return g; } }); B = px; fn((x, z) => [x * m[0] + z * m[1] + m[2], x * m[3] + z * m[4] + m[5]]); B = orig; seen.forEach(g => g.m = null); };
    const I4 = new THREE.Matrix4();
    const add = (g, geo, s, col) => { /* respects the local frame, as Geo.v applies it */ B[g].add(geo, I4, s, col, V); };
    const merlons = (x0, z0, x1, z1, y, t, col) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 1.9), dx = (x1 - x0) / L, dz = (z1 - z0) / L, w = .5; for (let i = 0; i < n; i++) { const c = (i + .5) * L / n, X = x0 + dx * c, Z = z0 + dz * c, nx = dz * t / 2, nz = -dx * t / 2, p = [[X - dx * w - nx, Z - dz * w - nz], [X - dx * w + nx, Z - dz * w + nz], [X + dx * w + nx, Z + dz * w + nz], [X + dx * w - nx, Z + dz * w - nz]]; const g = B.brick; g.wall(p[1][0], p[1][1], p[2][0], p[2][1], y, y + 1.05, 2.88, col); g.wall(p[3][0], p[3][1], p[0][0], p[0][1], y, y + 1.05, 2.88, col); g.wall(p[2][0], p[2][1], p[3][0], p[3][1], y, y + 1.05, 2.88, col); g.wall(p[0][0], p[0][1], p[1][0], p[1][1], y, y + 1.05, 2.88, col); g.quad([p[0][0], y + 1.05, p[0][1]], [p[3][0], y + 1.05, p[3][1]], [p[2][0], y + 1.05, p[2][1]], [p[1][0], y + 1.05, p[1][1]], [0, 0, .3, 0, .3, .2, 0, .2], col); } };

    await step('city', .05);
    /* ---------- ground: paved streets, earth strip inside the walls ---------- */
    for (let c = 0; c < 9; c++) for (let r = 0; r < 8; r++) { zone((P.xs[c] + P.xs[c + 1]) / 2, (P.zs[r] + P.zs[r + 1]) / 2); if (c === 8 && r === 0) { B.green.tri([283.9, 0, -355], [283.9, 0, -251.25], [385, 0, -251.25], [71, 89, 71, 63, 96, 63], hex('#8a8f58')); B.dirt.tri([283.9, .02, -262], [283.9, .02, -251.25], [385, .02, -251.25], [94, 87, 94, 84, 128, 84], hex('#cdbb98')); continue; } const g = G('paving', (P.xs[c] + P.xs[c + 1]) / 2, (P.zs[r] + P.zs[r + 1]) / 2); g.flat(P.xs[c], P.zs[r], P.xs[c + 1], P.zs[r + 1], 0, 7, WHITE); }
    zone(0, 0); { const g = G('dirt', 0, 0), c = hex('#cdbb98'), X = P.X, Z = P.Z, a = 365, b = 335; g.flat(-X, -Z, 283.9, -b, .03, 3, c); g.flat(-X, b, X, Z, .03, 3, c); g.flat(-X, -b, -a, b, .03, 3, c); g.flat(a, -251.25, X, b, .03, 3, c); const pg = G('paving', 0, 0); pg.flat(P.cx - 5, -Z - 6, P.cx + 5, -b, .05, 7, WHITE); pg.flat(P.cx - 5, b, P.cx + 5, Z + 6, .05, 7, WHITE); pg.flat(-X - 6, -5, -a, 5, .05, 7, WHITE); pg.flat(a, -5, X + 6, 5, .05, 7, WHITE); }

    /* ---------- gates, all four alike ---------- */
    const BR = hex('#fff4ea'), GH = 16.4;
    const gate = (x, z, rot) => { zone(x, z); withM(local(x, z, rot), W => { /* local +z points out of the town */
      const holes = [[-6.7, 0, 1.9, 3.5, 1], [-2.45, 0, 3.6, 5.8, 1], [2.45, 0, 3.6, 5.8, 1], [6.7, 0, 1.9, 3.5, 1]], f = [...holes]; for (let i = 0; i < 9; i++) { f.push([(i - 4) * 2.1, 8.1, 1.05, 2.2, 1]); f.push([(i - 4) * 2.1, 12.1, .95, 1.9, 0]); }
      const front = extr(shapeWall(20, GH, f), 2.2); front.translate(0, 0, -2.2); add('brick', front, 2.88, BR);
      const back = extr(shapeWall(20, 10.6, [...holes, ...Array.from({ length: 6 }, (_, i) => [(i - 2.5) * 3, 7, 1.7, 2.7, 1])]), 1.4); back.translate(0, 0, -17.4); add('brick', back, 2.88, BR);
      for (const s of [-1, 1]) { const a = s < 0 ? -10 : 8.8, b = s < 0 ? -8.8 : 10; B.brick.box(a, -16, b, -2.2, 0, 10.6, 2.88, BR); }
      for (const [y, d] of [[6.9, .28], [7.4, .4], [11.1, .26], [11.5, .4], [15.6, .3], [16, .46]]) B.stone.box(-10, -.02, 10, d, y, y + (d > .35 ? .22 : .34), 3, STONE);
      for (let i = 0; i <= 9; i++) for (const [y, h] of [[7.62, 3.45], [11.72, 3.85]]) { const X = (i - 4.5) * 2.1; B.brick.box(X - .2, 0, X + .2, .16, y, y + h, 2.88, BR); B.stone.box(X - .26, 0, X + .26, .22, y + h - .28, y + h, 3, STONE); }
      for (const hx of [-4.75, 0, 4.75]) B.brick.box(hx - .42, 0, hx + .42, .3, 0, 6.9, 2.88, BR);
      merlons(-10, -.5, 10, -.5, GH, .6, BR); B.roof.quad([-10, GH - .5, -.8], [10, GH - .5, -.8], [10, GH - .9, -4.8], [-10, GH - .9, -4.8], [0, 0, 5.5, 0, 5.5, 1, 0, 1], WHITE); 
      for (const s of [-1, 1]) { const tx = s * 13.4, tz = 1.6; B.stone.box(tx - 4.6, tz - 4.6, tx + 4.6, tz + 4.6, 0, 2.2, 3, hex('#cfc4b2')); B.brick.drum(tx, tz, 4.75, 4.1, 2.2, 5.2, 16, 2.88, BR, true); B.brick.drum(tx, tz, 3.75, 3.75, 5.2, 25.6, 16, 2.88, BR, true); B.stone.drum(tx, tz, 4, 4, 22.9, 23.3, 16, 3, STONE); B.stone.drum(tx, tz, 4.05, 4.05, 25.5, 25.9, 16, 3, STONE);
        for (let l = 0; l < 4; l++) for (let k = 0; k < 8; k++) { const a = (k * 2 + (l & 1) + .5) / 16 * 6.28318, r = 3.75 * Math.cos(Math.PI / 16); opening(12, tx + Math.cos(a) * r, tz + Math.sin(a) * r, -Math.sin(a), Math.cos(a), 6.2 + l * 4.2, 1.1, 2.3, .03); }
        for (let k = 0; k < 16; k += 1) { const a = (k + .5) / 16 * 6.28318, X = tx + Math.cos(a) * 3.8, Z = tz + Math.sin(a) * 3.8; if (k % 2) B.brick.drum(X, Z, .62, .62, 25.9, 27.1, 4, 2.88, BR, true, a + .785); } }
      for (const [X, Y] of [[-4.7, 3], [4.7, 3], [0, 3]]) { const p = W(X, .7); out.torches.push([p[0], Y + 1.2, p[1]]); }
      /* solid parts */ for (const s of [-1, 1]) { const p = W(s * 13.4, 1.6); block(p[0] - 4.6, p[1] - 4.6, p[0] + 4.6, p[1] + 4.6, 27); }
      }); };
    const dirs = [[P.cx, -P.Z, Math.PI], [P.cx, P.Z, 0], [P.X, 0, Math.PI / 2], [-P.X, 0, -Math.PI / 2]]; dirs.forEach(d => gate(...d));
    await step('city', .15);
    /* ---------- walls: brick outside, split cobbles with brick courses inside ---------- */
    const wallRun = (ax, az, bx, bz) => { /* outside is on the left when walking a to b */
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 40)), dx = (bx - ax) / L, dz = (bz - az) / L, nx = dz, nz = -dx, t = P.wallT / 2;
      for (let i = 0; i < n; i++) { const a = i * L / n, b = (i + 1) * L / n, p = (s, o) => [ax + dx * s + nx * o, az + dz * s + nz * o], [x0, z0] = p(a, t), [x1, z1] = p(b, t), [x2, z2] = p(b, -t), [x3, z3] = p(a, -t); zone((x0 + x2) / 2, (z0 + z2) / 2);
        const [f0, g0] = p(a, t + .45), [f1, g1] = p(b, t + .45); B.stone.wall(f0, g0, f1, g1, -1.2, .9, 3, hex('#c9bfae')); B.stone.quad([f1, .9, g1], [f0, .9, g0], [x0, 1.15, z0], [x1, 1.15, z1], [0, 0, 9, 0, 9, .15, 0, .15], hex('#c9bfae'));
        B.brick.wall(x0, z0, x1, z1, .9, P.wallH, 2.88, BR, a); B.cobble.wall(x2, z2, x3, z3, 0, P.wallH, 2.48, WHITE, a); B.slabs.quad([x3, P.wallH - .02, z3], [x2, P.wallH - .02, z2], [x1, P.wallH - .02, z1], [x0, P.wallH - .02, z0], [0, 0, L / n / 6, 0, L / n / 6, .4, 0, .4], hex('#d8cfc0'));
        const [m0, k0] = p(a, t - .28), [m1, k1] = p(b, t - .28); merlons(m0, k0, m1, k1, P.wallH, .55, BR); for (const [o, s] of [[t + .1, 1]]) { const [c0, e0] = p(a, o), [c1, e1] = p(b, o); B.stone.wall(c0, e0, c1, e1, P.wallH - .5, P.wallH - .15, 3, STONE); } }
      const N = Math.ceil(L); for (let i = 0; i <= N; i++) { const X = ax + dx * i, Z = az + dz * i; block(X - 1.2, Z - 1.2, X + 1.2, Z + 1.2, P.wallH + 1); } };
    const g0 = 17.6, X = P.X, Z = P.Z, cx = P.cx, cut = P.cut;
    wallRun(-X, -Z, cx - g0, -Z); wallRun(cx + g0, -Z, cut.x, -Z); wallRun(cut.x, -Z, X, cut.z); wallRun(X, cut.z, X, -g0); wallRun(X, g0, X, Z); wallRun(X, Z, cx + g0, Z); wallRun(cx - g0, Z, -X, Z); wallRun(-X, Z, -X, g0); wallRun(-X, -g0, -X, -Z);
    const tower = (x, z, corner) => { zone(x, z); const r = corner ? 4.6 : 3.7, h = corner ? 14.4 : 12.6; B.stone.drum(x, z, r + .4, r + .3, -1.2, 1.1, 8, 3, hex('#c9bfae'), true, .3927); B.brick.drum(x, z, r, r, 1.1, h, 8, 2.88, BR, true, .3927); B.stone.drum(x, z, r + .16, r + .16, h - .3, h, 8, 3, STONE, true, .3927); const roof = tint(pick(ROOF));
      for (let i = 0; i < 8; i++) { const a = .3927 + i * .7854, b = a + .7854, q = r + .65, p = [x + Math.cos(b) * q, h - .1, z + Math.sin(b) * q], s = [x + Math.cos(a) * q, h - .1, z + Math.sin(a) * q], t = [x, h + r * .62, z]; slope(p, s, t, t, roof); const m = (a + b) / 2, ap = r * Math.cos(.3927); for (const y of [4.4, 8.9]) if ((i + (y > 5 ? 1 : 0)) % 2) opening(12, x + Math.cos(m) * ap, z + Math.sin(m) * ap, -Math.sin(m), Math.cos(m), y, 1.05, 2.1, .03); } block(x - r, z - r, x + r, z + r, h + 1.5); };
    for (let i = 1; i < 9; i++) if (i !== P.cardo) { if (i < 8) tower(P.xs[i], -Z); tower(P.xs[i], Z); } for (let i = 1; i < 8; i++) if (i !== P.dec) { if (i > 1) tower(X, P.zs[i]); tower(-X, P.zs[i]); }
    [[-X, -Z], [-X, Z], [X, Z], [cut.x, -Z], [X, cut.z]].forEach(p => tower(...p, true));
    await step('city', .28);

    /* ---------- ordinary blocks ---------- */
    const special = { '7,0': 1, '8,0': 1, '4,2': 1, '4,3': 1, '3,3': 1, '2,5': 1, '6,4': 1 };
    for (let c = 0; c < 9; c++) for (let r = 0; r < 8; r++) {
      const b = P.block(c, r), mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2; zone(mx, mz); if (special[c + ',' + r]) continue; podium(b, 1.2);
      const k = clamp(1 - Math.hypot(mx - cx, mz) / 400); fill(b.x0, b.z0, b.x1, b.z1, b, k);
      if (r === P.dec - 1 || r === P.dec) if (R() < .6) { const q = r === P.dec ? [b.x0, b.z0, b.x1, b.z0] : [b.x1, b.z1, b.x0, b.z1]; portico(...q, HB, 1); }
      if (c === P.cardo && R() < .6) portico(b.x0, b.z1, b.x0, b.z0, HB, 1); if (c === P.cardo - 1 && R() < .6) portico(b.x1, b.z0, b.x1, b.z1, HB, 1);
      if (R() < .22) out.smoke.push([lerp(b.x0, b.x1, R()), 9, lerp(b.z0, b.z1, R())]); if (c % 3 === 0 && r % 2) await step('city', .28 + .4 * (c * 8 + r) / 72);
    }
    /* corner garden beside the slanting wall */
    { const b = P.block(8, 0); zone(b.x0 + 20, b.z1 - 20); podium({ x0: b.x0, x1: b.x0 + 34, z0: b.z1 - 32, z1: b.z1 }, 1); fill(b.x0, b.z1 - 32, b.x0 + 34, b.z1, { x0: b.x0, x1: b.x0 + 34, z0: b.z1 - 32, z1: b.z1 }, .2); for (let i = 0; i < 46; i++) { const x = b.x0 + R() * 74, z = b.z0 + R() * 74; if (x - 284 < (z + 355) * .97 - 12 && !(x < b.x0 + 38 && z > b.z1 - 36)) tree(R() < .5 ? 'oak' : 'cypress', x, z, .7 + R() * .3, 0); } }

    /* ---------- the great house, col 6 row 4 ---------- */
    { const b = P.block(6, 4), S = b; zone((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); podium(b, 1.2); const x0 = b.x0 + 14, x1 = x0 + 34; 
      court(x0, b.z0, x1, b.z0 + 24, 5, [1, 0, 0, 0], .7, { inward: true, w: 8 }); court(x0, b.z0 + 24, x1, b.z1, 4.6, [0, 0, 1, 0], .1, { w: 5.4, garden: true });
      fill(b.x0, b.z0, x0, b.z1, S, .5); fill(x1, b.z0, b.x1, b.z1, S, .5); AT.domus = [(x0 + x1) / 2, (b.z0 + 24 + b.z1) / 2]; portico(b.x0, b.z0, b.x1, b.z0, HB, 1); }

    /* ---------- forum: square, porticoes, temple, basilica ---------- */
    { const a = P.block(4, 2), b = P.block(4, 3), F = { x0: a.x0, x1: a.x1, z0: a.z0, z1: b.z1 }, mx = (F.x0 + F.x1) / 2; AT.forum = { ...F, mx }; zone(mx, (F.z0 + F.z1) / 2);
      B.stone.box(F.x0 - 1.2, F.z0 - 1.2, F.x1 + 1.2, F.z1 + 1.2, 0, HB, 3, hex('#b9b0a2'), false); B.slabs.flat(F.x0 - 1.2, F.z0 - 1.2, F.x1 + 1.2, F.z1 + 1.2, HB, 6, WHITE);
      const d = 7.4, h = 5.6, y0 = HB + .45, roof = tint(ROOF[0]), wc = hex('#ecdcc0');
      const wing = (x0, z0, x1, z1, side) => { /* side: direction in which it opens */
        zone((x0 + x1) / 2, (z0 + z1) / 2); B.stone.box(x0 - (side[0] < 0 ? .7 : 0), z0 - (side[1] < 0 ? .7 : 0), x1 + (side[0] > 0 ? .7 : 0), z1 + (side[1] > 0 ? .7 : 0), HB, HB + .22, 3, STONE); B.stone.box(x0, z0, x1, z1, HB + .22, y0, 3, STONE); const L = Math.max(x1 - x0, z1 - z0), n = Math.round(L / 3.4), v = x1 - x0 < z1 - z0;
        for (let i = 0; i <= n; i++) { const t = i / n; for (const e of [0, 1]) { if (v) { const X = side[0] > 0 ? x1 - .5 - e * 3.5 : x0 + .5 + e * 3.5; column(X, lerp(z0 + .4, z1 - .4, t), y0, h - .5, e ? .24 : .32, e ? 2 : 0); } else { const Z = side[1] > 0 ? z1 - .5 - e * 3.5 : z0 + .5 + e * 3.5; column(lerp(x0 + .4, x1 - .4, t), Z, y0, h - .5, e ? .24 : .32, e ? 2 : 0); } } }
        if (v) { const X = side[0] > 0 ? x1 - .5 : x0 + .5; B.stone.box(X - .4, z0, X + .4, z1, y0 + h - .5, y0 + h + .35, 3, STONE); const bx = side[0] > 0 ? x0 : x1; side[0] > 0 ? wallP(bx, z0, bx, z1, y0, y0 + h, hex('#a94632'), hex('#3a2f2a')) : wallP(bx, z1, bx, z0, y0, y0 + h, hex('#a94632'), hex('#3a2f2a')); side[0] > 0 ? wallP(bx, z1, bx, z0, HB, y0 + h, wc, DADO[0]) : wallP(bx, z0, bx, z1, HB, y0 + h, wc, DADO[0]); for (let z = z0 + 3; z < z1 - 2; z += 4.4) opening(14, bx, z, 0, side[0] > 0 ? 1 : -1, y0 + 1.5, 3, 2.6, .05); block(side[0] > 0 ? bx : bx - 1, z0, side[0] > 0 ? bx + 1 : bx, z1, y0 + h + 1); }
        else { const Zc = side[1] > 0 ? z1 - .5 : z0 + .5; B.stone.box(x0, Zc - .4, x1, Zc + .4, y0 + h - .5, y0 + h + .35, 3, STONE); const bz = side[1] > 0 ? z0 : z1; side[1] > 0 ? wallP(x1, bz, x0, bz, y0, y0 + h, hex('#a94632'), hex('#3a2f2a')) : wallP(x0, bz, x1, bz, y0, y0 + h, hex('#a94632'), hex('#3a2f2a')); side[1] > 0 ? wallP(x0, bz, x1, bz, HB, y0 + h, wc, DADO[0]) : wallP(x1, bz, x0, bz, HB, y0 + h, wc, DADO[0]); block(x0, side[1] > 0 ? bz : bz - 1, x1, side[1] > 0 ? bz + 1 : bz, y0 + h + 1); }
        gable(x0, z0, x1, z1, y0 + h + .2, .4, wc, roof); };
      wing(F.x0, F.z0 + 4, F.x0 + d, F.z1, [1, 0]); wing(F.x1 - d, F.z0 + 4, F.x1, F.z1, [-1, 0]);
      /* entrance arch towards the decumanus */
      zone(mx, F.z1); { const s = extr(shapeWall(26, 11, [[0, 0, 5, 7.6, 1], [-8, 0, 3, 5, 1], [8, 0, 3, 5, 1]]), 3.4, 14); s.translate(mx, HB, F.z1 - 3.4); add('stone', s, 3, STONE); for (const [y, e] of [[8.2, .3], [8.7, .5], [11, .4]]) B.stone.box(mx - 13 - e, F.z1 - 3.4 - e, mx + 13 + e, F.z1 + e, HB + y, HB + y + .4, 3, STONE); for (const X of [-11.6, -4.2, 4.2, 11.6]) for (const Zc of [F.z1 + .5, F.z1 - 3.9]) { B.stone.box(mx + X - .6, Zc - .6, mx + X + .6, Zc + .6, HB, HB + 1.4, 3, STONE); column(mx + X, Zc, HB + 1.4, 6.9, .42, 0); } for (const [p, q] of [[-13, -9.5], [-6.5, -2.5], [2.5, 6.5], [9.5, 13]]) block(mx + p, F.z1 - 3.4, mx + q, F.z1, 11); }
      /* temple */
      zone(mx, F.z0 + 25); const tz0 = F.z0 + 8, tw = 9.4, td = 30, py = HB + 3.2, th = 9.6; AT.temple = [mx, tz0 + td];
      B.stone.box(mx - tw - 1, tz0 - 1, mx + tw + 1, tz0 + td + .6, HB, HB + .5, 3, STONE); B.stone.box(mx - tw - .5, tz0 - .5, mx + tw + .5, tz0 + td, HB, py - .35, 3, STONE); B.stone.box(mx - tw - .8, tz0 - .8, mx + tw + .8, tz0 + td + .3, py - .35, py, 3, STONE);
      for (let i = 0; i < 14; i++) B.stone.box(mx - 7, tz0 + td + .3, mx + 7, tz0 + td + .3 + (14 - i) * .42, HB + i * .21, HB + (i + 1) * .21, 3, STONE); for (const s of [-1, 1]) { B.stone.box(mx + s * 8 - 1, tz0 + td, mx + s * 8 + 1, tz0 + td + 6.4, HB, HB + 2.4, 3, STONE); B.stone.box(mx + s * 8 - .9, tz0 + td + 4, mx + s * 8 + .9, tz0 + td + 6, HB + 2.4, HB + 2.9, 3, STONE); }
      for (let i = 0; i < 6; i++) { const X = mx + (i - 2.5) * 3.45; column(X, tz0 + td - 1.1, py, th, .56, 0); if (i < 1 || i > 4) for (const o of [4.6, 8.1]) column(X, tz0 + td - o, py, th, .56, 0); }
      const c1 = tz0 + td - 10; wallP(mx - tw, tz0, mx + tw, tz0, py, py + th, hex('#f2ead8')); wallP(mx + tw, tz0, mx + tw, c1, py, py + th, hex('#f2ead8')); wallP(mx - tw, c1, mx - tw, tz0, py, py + th, hex('#f2ead8')); wallP(mx + tw, c1, mx - tw, c1, py, py + th, hex('#f2ead8')); for (let k = 0; k < 7; k++) for (const s of [-1, 1]) column(mx + s * (tw + .02), tz0 + .4 + k * (c1 - tz0 - .8) / 6, py, th, .5, 0); opening(8, mx, c1, -1, 0, py, 4.2, 7);
      const ey = py + th; B.stone.box(mx - tw - .4, tz0 - .4, mx + tw + .4, tz0 + td + .1, ey, ey + 1.1, 3, STONE); B.stone.box(mx - tw - .9, tz0 - .9, mx + tw + .9, tz0 + td + .6, ey + 1.1, ey + 1.5, 3, STONE); B.wood.quad([mx - tw, ey - .01, tz0], [mx + tw, ey - .01, tz0], [mx + tw, ey - .01, tz0 + td], [mx - tw, ey - .01, tz0 + td], [0, 0, 9, 0, 9, 15, 0, 15], WOOD);
      const ry = ey + 1.5, rt = ry + tw * .46; slope([mx - tw - 1.1, ry - .1, tz0 - 1], [mx - tw - 1.1, ry - .1, tz0 + td + .7], [mx, rt, tz0 + td + .7], [mx, rt, tz0 - 1], WHITE); slope([mx + tw + 1.1, ry - .1, tz0 + td + .7], [mx + tw + 1.1, ry - .1, tz0 - 1], [mx, rt, tz0 - 1], [mx, rt, tz0 + td + .7], WHITE); ridge(mx, rt, tz0 - 1, mx, rt, tz0 + td + .7, WHITE);
      B.stone.tri([mx - tw, ry, tz0 + td - .1], [mx + tw, ry, tz0 + td - .1], [mx, rt - .5, tz0 + td - .1], [0, 0, 6, 0, 3, 1.4], hex('#d9b7a0')); B.stone.tri([mx + tw, ry, tz0 + .1], [mx - tw, ry, tz0 + .1], [mx, rt - .5, tz0 + .1], [0, 0, 6, 0, 3, 1.4], STONE);
      for (const s of [-1, 1]) { const x0 = mx + s * (tw + 1.1), dx = -s * (tw + 1.1); for (const [o, t] of [[.72, .5]]) { const p0 = [x0, ry - .1, tz0 + td + o], p1 = [mx, rt + .05, tz0 + td + o]; s < 0 ? B.stone.quad(p0, p1, [p1[0], p1[1] + t, p1[2]], [p0[0], p0[1] + t, p0[2]], [0, 0, 3.4, 0, 3.4, .2, 0, .2], STONE) : B.stone.quad(p1, p0, [p0[0], p0[1] + t, p0[2]], [p1[0], p1[1] + t, p1[2]], [0, 0, 3.4, 0, 3.4, .2, 0, .2], STONE); } }
      block(mx - tw - 1, tz0 - 1, mx + tw + 1, c1, rt); block(mx - tw, c1, mx + tw, tz0 + td, py);
      B.stone.box(mx - 2, tz0 + td + 11, mx + 2, tz0 + td + 13.4, HB, HB + 1.7, 3, STONE); out.smoke.push([mx, 2.2, tz0 + td + 12]);
      /* statue base, honorary columns, stalls */
      const sz = lerp(tz0 + td, F.z1, .55); B.stone.box(mx - 1.9, sz - 1.9, mx + 1.9, sz + 1.9, HB, HB + .4, 3, STONE); B.stone.box(mx - 1.35, sz - 1.35, mx + 1.35, sz + 1.35, HB + .4, HB + 2.8, 3, STONE); B.stone.box(mx - 1.6, sz - 1.6, mx + 1.6, sz + 1.6, HB + 2.8, HB + 3, 3, STONE); AT.statue = [mx, HB + 3, sz]; for (const s of [-1, 1]) for (const k of [-24, 24]) { const X = mx + s * 13, Zc = sz + k; B.stone.box(X - .9, Zc - .9, X + .9, Zc + .9, HB, HB + 1.6, 3, STONE); column(X, Zc, HB + 1.6, 7.2, .45, 0); B.stone.box(X - .6, Zc - .6, X + .6, Zc + .6, HB + 8.8, HB + 9.2, 3, STONE); }
      for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, X = mx + s * (15 + R() * 8), Zc = sz - 44 + (i >> 1) * 8 + R() * 2; if (Math.abs(Zc - sz + 24) < 3 || Math.abs(Zc - sz - 24) < 3 || Zc < tz0 + td - 6) continue; const w = 1.5, c = tint(pick(CLOTH)), q = (a, y, o) => [X + a, y, Zc + o]; for (const a of [-w, w]) for (const o of [-1.1, 1.1]) B.wood.drum(X + a, Zc + o, .05, .05, HB, HB + 2.2, 5, 2, WOOD, false); B.cloth.quad(q(-w - .2, HB + 2.1, 1.3), q(w + .2, HB + 2.1, 1.3), q(w + .2, HB + 2.75, 0), q(-w - .2, HB + 2.75, 0), [0, 0, 3, 0, 3, 1, 0, 1], c); B.cloth.quad(q(w + .2, HB + 2.1, -1.3), q(-w - .2, HB + 2.1, -1.3), q(-w - .2, HB + 2.75, 0), q(w + .2, HB + 2.75, 0), [0, 0, 3, 0, 3, 1, 0, 1], c); B.wood.box(X - w + .1, Zc - .5, X + w - .1, Zc + .5, HB, HB + .85, 2, WOOD); for (let k = 0; k < 5; k++) { const bx = X - 1.1 + k * .55; B.cloth.drum(bx, Zc, .2, .24, HB + .85, HB + 1.02, 7, 2, tint(hex(['#8a5a2c', '#a83a26', '#7f8a3a', '#d2a24a'][R() * 4 | 0]))); } }
      out.forumFolk = { x0: F.x0 + d + 2, x1: F.x1 - d - 2, z0: tz0 + td + 8, z1: F.z1 - 6 };
      /* basilica to the west, col 3 row 3 */
      const q = P.block(3, 3); zone((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2); podium(q, 1.2); const bx1 = q.x1, bx0 = bx1 - 26, bz0 = q.z0 + 4, bz1 = q.z1 - 4, bc = hex('#ecdfc6'); wallP(bx0, bz0, bx1, bz0, HB, 8.5, bc, DADO[0]); wallP(bx1, bz0, bx1, bz1, HB, 8.5, bc, DADO[0]); wallP(bx1, bz1, bx0, bz1, HB, 8.5, bc, DADO[0]); wallP(bx0, bz1, bx0, bz0, HB, 8.5, bc, DADO[0]);
      const n0 = bx0 + 6, n1 = bx1 - 6; slope([bx0 - .5, 8.3, bz0 - .4], [bx0 - .5, 8.3, bz1 + .4], [n0, 10.6, bz1 + .4], [n0, 10.6, bz0 - .4], roof); slope([bx1 + .5, 8.3, bz1 + .4], [bx1 + .5, 8.3, bz0 - .4], [n1, 10.6, bz0 - .4], [n1, 10.6, bz1 + .4], roof); wallP(n0, bz0, n1, bz0, 8.4, 15, bc); wallP(n1, bz0, n1, bz1, 10, 15, bc); wallP(n1, bz1, n0, bz1, 8.4, 15, bc); wallP(n0, bz1, n0, bz0, 10, 15, bc); B.plaster.tri([bx0, 8.5, bz1], [n0, 8.5, bz1], [n0, 10.6, bz1], [0, 0, 1, 0, 1, .5], bc); B.plaster.tri([n1, 8.5, bz1], [bx1, 8.5, bz1], [n1, 10.6, bz1], [0, 0, 1, 0, 0, .5], bc);
      for (let z = bz0 + 3; z < bz1 - 2; z += 4.2) { opening(12, n1, z, 0, 1, 11.4, 1.8, 2.7); opening(12, n0, z, 0, -1, 11.4, 1.8, 2.7); opening(12, bx1, z, 0, 1, 3, 2, 3.2); opening(12, bx0, z, 0, -1, 3, 2, 3.2); } for (const X of [n0 + 3, (n0 + n1) / 2, n1 - 3]) opening(12, X, bz1, -1, 0, 9.6, 2, 3.2); opening(8, (n0 + n1) / 2, bz1, -1, 0, HB, 4, 6); gable(n0, bz0, n1, bz1, 15, .42, bc, roof); block(bx0, bz0, bx1, bz1, 10); block(n0, bz0, n1, bz1, 17); fill(q.x0, q.z0, bx0 - 2, q.z1, { x0: q.x0, x1: 1e9, z0: q.z0, z1: q.z1 }, .9);
    }
    await step('city', .74);

    /* ---------- theatre, col 7 row 0 ---------- */
    { const b = P.block(7, 0), mx = (b.x0 + b.x1) / 2, cz = b.z0 + 39; AT.theatre = [mx, cz]; zone(mx, cz); podium({ x0: b.x0, x1: b.x1, z0: b.z0 + 1, z1: b.z1 }, 1); const ro = 35, ri = 9.5, n = 18, H = 14.5;
      const seat = (r0, r1, y0, y1, k) => { const N = 40; for (let i = 0; i < N; i++) { const a = Math.PI + i / N * Math.PI, c = a + Math.PI / N, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(c), sb = Math.sin(c), aisle = i % 8 === 0, col = aisle ? hex('#c9beaa') : k; B.stone.quad([mx + ca * r0, y0, cz + sa * r0], [mx + cb * r0, y0, cz + sb * r0], [mx + cb * r0, y1, cz + sb * r0], [mx + ca * r0, y1, cz + sa * r0], [i, 0, i + 1, 0, i + 1, .15, i, .15], mul(col, .82)); B.stone.quad([mx + ca * r0, y1, cz + sa * r0], [mx + cb * r0, y1, cz + sb * r0], [mx + cb * r1, y1, cz + sb * r1], [mx + ca * r1, y1, cz + sa * r1], [i, 0, i + 1, 0, i + 1, .3, i, .3], col); } };
      const tiers = 22; for (let i = 0; i < tiers; i++) { const r0 = lerp(ri + 1.2, ro - 4, i / tiers), r1 = lerp(ri + 1.2, ro - 4, (i + 1) / tiers); seat(r0, r1, HB + .9 + i * .47, HB + .9 + (i + 1) * .47, i % 8 === 7 ? hex('#b9ad98') : STONE); } const topY = HB + .9 + tiers * .47;
      seat(ro - 4, ro - .7, topY, topY + .4, hex('#d8cdb8')); { const N = 40; for (let i = 0; i < N; i++) { const a = Math.PI + i / N * Math.PI, c = a + Math.PI / N; B.slabs.tri([mx, HB + .04, cz], [mx + Math.cos(c) * (ri + 1.2), HB + .04, cz + Math.sin(c) * (ri + 1.2)], [mx + Math.cos(a) * (ri + 1.2), HB + .04, cz + Math.sin(a) * (ri + 1.2)], [0, 0, Math.cos(c) * 1.8, Math.sin(c) * 1.8, Math.cos(a) * 1.8, Math.sin(a) * 1.8], WHITE); } } B.slabs.flat(mx - ri - 1.2, cz, mx + ri + 1.2, cz + 4, HB + .04, 6, WHITE);
      /* outer ring of arches */
      const bw = 2 * ro * Math.sin(Math.PI / n / 2) + .06, bay = extr(shapeWall(bw, H, [[0, 0, bw * .56, 4.8, 1], [0, 6.4, bw * .5, 4.3, 1]]), .9, 8); for (let i = 0; i < n; i++) { const a = Math.PI + (i + .5) / n * Math.PI, rr = ro * Math.cos(Math.PI / n / 2); B.brick.add(bay, mat4(mx + Math.cos(a) * (rr - .9), HB, cz + Math.sin(a) * (rr - .9), Math.PI / 2 - a), 2.88, BR, V); }
      for (let i = 0; i <= n; i++) { const a = Math.PI + i / n * Math.PI, X = mx + Math.cos(a) * (ro + .15), Zc = cz + Math.sin(a) * (ro + .15); column(X, Zc, HB, 5.4, .36, 0); column(X, Zc, HB + 6.3, 5.2, .3, 0); } for (const [y, o] of [[5.5, .45], [12, .45], [14.4, .3]]) for (let i = 0; i < 36; i++) { const a = Math.PI + i / 36 * Math.PI, c = a + Math.PI / 36, q = (r, t, Y) => [mx + Math.cos(t) * r, HB + Y, cz + Math.sin(t) * r]; B.stone.quad(q(ro + o, c, y), q(ro + o, a, y), q(ro + o, a, y + .6), q(ro + o, c, y + .6), [0, 0, 1, 0, 1, .2, 0, .2], STONE); B.stone.quad(q(ro - .9, a, y + .6), q(ro - .9, c, y + .6), q(ro + o, c, y + .6), q(ro + o, a, y + .6), [0, 0, 1, 0, 1, .4, 0, .4], STONE); B.stone.quad(q(ro + o, a, y), q(ro + o, c, y), q(ro - .1, c, y), q(ro - .1, a, y), [0, 0, 1, 0, 1, .4, 0, .4], STONE); }
      for (let i = 0; i < 40; i++) { const a = Math.PI + i / 40 * Math.PI, c = a + Math.PI / 40, r = ro - .9; B.brick.quad([mx + Math.cos(a) * r, topY, cz + Math.sin(a) * r], [mx + Math.cos(c) * r, topY, cz + Math.sin(c) * r], [mx + Math.cos(c) * r, HB + H, cz + Math.sin(c) * r], [mx + Math.cos(a) * r, HB + H, cz + Math.sin(a) * r], [i, 0, i + 1, 0, i + 1, 1.2, i, 1.2], BR); }
      for (const s of [-1, 1]) { const p = [mx + s * (ri + 1.2), cz], q = [mx + s * (ro - .7), cz]; const pts = [[p[0], HB, cz], [q[0], HB, cz], [q[0], topY, cz], [p[0], HB + 1.4, cz]]; s > 0 ? B.brick.quad(pts[0], pts[1], pts[2], pts[3], [0, 0, 8, 0, 8, 4, 0, .4], BR) : B.brick.quad(pts[1], pts[0], pts[3], pts[2], [8, 0, 0, 0, 0, .4, 8, 4], BR); }
      /* stage building */
      const s0 = cz + 4, sw = 25, sh = 13.5; B.stone.box(mx - sw + 4, s0, mx + sw - 4, s0 + .5, HB, HB + 1.35, 3, STONE); B.wood.flat(mx - sw + 4, s0 + .5, mx + sw - 4, s0 + 6, HB + 1.3, 2, WHITE); const fr = s0 + 6;
      { /* front faces north, towards the seats */ B.plaster.wall(mx - sw, fr, mx + sw, fr, HB, HB + sh, 5, hex('#b9583c')); B.brick.wall(mx + sw, fr + 4.5, mx - sw, fr + 4.5, HB, HB + sh, 2.88, BR); B.brick.wall(mx + sw, fr, mx + sw, fr + 4.5, HB, HB + sh, 2.88, BR); B.brick.wall(mx - sw, fr + 4.5, mx - sw, fr, HB, HB + sh, 2.88, BR); slope([mx - sw - .4, HB + sh - .1, fr + 5], [mx + sw + .4, HB + sh - .1, fr + 5], [mx + sw + .4, HB + sh + 2, fr - .1], [mx - sw - .4, HB + sh + 2, fr - .1], WHITE); B.plaster.wall(mx - sw, fr, mx + sw, fr, HB + sh, HB + sh + 1.9, 5, hex('#b9583c'));
        for (const l of [0, 1]) { const y = HB + 1.3 + l * 6.1, h = l ? 4.5 : 5; for (let i = 0; i < 12; i++) { const X = mx + (i - 5.5) * 3.7; column(X, fr - 1.3, y + (l ? .3 : .5), h, .33 - l * .04, l ? 3 : 0); B.stone.box(X - .5, fr - 1.8, X + .5, fr, y, y + (l ? .3 : .5), 3, STONE); } B.stone.box(mx - 22, fr - 1.8, mx + 22, fr, y + h + .3 + (l ? 0 : .2), y + h + 1, 3, STONE); for (const X of [-14.8, 0, 14.8]) opening(l ? 12 : 8, mx + X, fr, 1, 0, y, l ? 2.4 : X ? 2.6 : 3.4, l ? 4 : X ? 4 : 4.8, .06); for (const X of [-7.4, 7.4, -18.5, 18.5]) opening(14, mx + X, fr, 1, 0, y + .8, 2.7, 3, .06); }
        for (const s of [-1, 1]) { const x0 = mx + s * (sw - 4), x1 = mx + s * (sw + 4), a = Math.min(x0, x1), c = Math.max(x0, x1); B.brick.wall(a, cz + 1, c, cz + 1, HB, 10.5, 2.88, BR); B.brick.wall(c, cz + 1, c, fr + 4.5, HB, 10.5, 2.88, BR); B.brick.wall(a, fr + 4.5, a, cz + 1, HB, 10.5, 2.88, BR); B.brick.wall(c, fr + 4.5, a, fr + 4.5, HB, 10.5, 2.88, BR); hip(a, cz + 1, c, fr + 4.5, 10.5, .4, WHITE); opening(12, mx + s * sw, cz + 1, 1, 0, HB, 2.6, 4.2); block(a, cz + 1, c, fr + 4.5, 12); } }
      block(mx - sw, fr, mx + sw, fr + 4.5, HB + sh + 1); for (let z = cz - ro; z < cz; z++) for (let x = mx - ro; x < mx + ro; x++) { const r = Math.hypot(x + .5 - mx, z + .5 - cz); if (r < ro) { const h = r < ri + 1.2 ? 0 : r > ro - 1 ? HB + H : HB + .9 + (r - ri) / (ro - 4 - ri) * tiers * .47; if (h) block(x, z, x + 1, z + 1, h); } }
      /* portico behind the stage */
      const pz0 = fr + 5.5, pz1 = b.z1; zone(mx, pz1); const o = { x0: b.x0 + 1, x1: b.x1 - 1, z0: pz0, z1: pz1 - .5 }, w = 4.4, i = { x0: o.x0 + w, x1: o.x1 - w, z0: o.z0 + w, z1: o.z1 - w }; wallP(o.x1, o.z0, o.x1, o.z1, HB, 5.3, hex('#ead9ba'), DADO[1]); wallP(o.x1, o.z1, o.x0, o.z1, HB, 5.3, hex('#ead9ba'), DADO[1]); wallP(o.x0, o.z1, o.x0, o.z0, HB, 5.3, hex('#ead9ba'), DADO[1]); opening(8, mx, o.z1, -1, 0, HB, 3, 3.9); ring(o, i, 4.6, .38, WHITE, false); B.slabs.flat(o.x0, o.z0, o.x1, o.z1, HB + .03, 6, WHITE); B.green.flat(i.x0 + 1, i.z0 + 1, i.x1 - 1, i.z1 - 1, HB + .1, 4, hex('#74874a'));
      const nx = 20, nz = 4; for (let k = 0; k <= nx; k++) for (const Zc of [i.z0, i.z1]) column(lerp(i.x0, i.x1, k / nx), Zc, HB, 3.9, .26, 0); for (let k = 1; k < nz; k++) for (const Xc of [i.x0, i.x1]) column(Xc, lerp(i.z0, i.z1, k / nz), HB, 3.9, .26, 0); for (let k = 0; k < 8; k++) tree(k % 2 ? 'cypress' : 'fruit', lerp(i.x0 + 5, i.x1 - 5, k / 7), (i.z0 + i.z1) / 2, .6); block(o.x0, o.z1 - 1, o.x1, o.z1, 5.5);
    }
    await step('city', .8);

    /* ---------- baths, col 2 row 5 ---------- */
    { const b = P.block(2, 5); zone((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); podium(b, 1.2); const c = hex('#e9d9bb'), dd = DADO[0], r = ROOF[0]; AT.baths = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2];
      const hall = (x0, z0, x1, z1, h, st) => { wallP(x0, z0, x1, z0, HB, h, c, st[0] && dd); wallP(x1, z0, x1, z1, HB, h, c, st[1] && dd); wallP(x1, z1, x0, z1, HB, h, c, st[2] && dd); wallP(x0, z1, x0, z0, HB, h, c, st[3] && dd); const n = Math.round((x1 - x0) / 4.4), m = Math.round((z1 - z0) / 4.4); for (let i = 0; i < n; i++) { const X = lerp(x0, x1, (i + .5) / n); opening(12, X, z1, -1, 0, h - 4.2, 2.1, 3.2); opening(12, X, z0, 1, 0, h - 4.2, 2.1, 3.2); } for (let i = 0; i < m; i++) { const Zc = lerp(z0, z1, (i + .5) / m); opening(12, x1, Zc, 0, 1, h - 4.2, 2.1, 3.2); opening(12, x0, Zc, 0, -1, h - 4.2, 2.1, 3.2); } gable(x0, z0, x1, z1, h, .42, c, r); block(x0, z0, x1, z1, h + 2); };
      hall(b.x0 + 2, b.z0 + 2, b.x0 + 32, b.z0 + 17, 12, [1, 0, 0, 1]); hall(b.x0 + 2, b.z0 + 17, b.x0 + 32, b.z0 + 31, 9.5, [0, 0, 0, 1]); hall(b.x0 + 2, b.z0 + 31, b.x0 + 32, b.z0 + 45, 11, [0, 0, 1, 1]);
      const ax = b.x0 + 17, az = b.z0 + 58; B.brick.drum(ax, az, 9.6, 9.6, HB, 9, 28, 2.88, BR); for (let i = 0; i < 7; i++) { const a = i / 6 * Math.PI, q = 9.6 * .995; opening(12, ax + Math.cos(a) * q, az + Math.sin(a) * q, -Math.sin(a), Math.cos(a), 4.6, 2, 3.2); } for (let k = 0; k < 7; k++) { const t0 = k / 7 * 1.36, t1 = (k + 1) / 7 * 1.36; B.slabs.drum(ax, az, 9.8 * Math.cos(t0), 9.8 * Math.cos(t1), 9 + 6.4 * Math.sin(t0), 9 + 6.4 * Math.sin(t1), 28, 6, hex('#d9cdb8'), false); } B.stone.drum(ax, az, 2.1, 2.1, 15.1, 15.6, 14, 3, STONE, false); block(ax - 9, az - 9, ax + 9, az + 9, 14); house(b.x0 + 2, b.z0 + 48, b.x0 + 6.5, b.z1 - 1, 4, [0, 0, 1, 1], .1, 'gable'); out.smoke.push([b.x0 + 5, 9, b.z0 + 52], [b.x0 + 27, 12, b.z0 + 47]);
      const o = { x0: b.x0 + 33.5, x1: b.x1 - 1, z0: b.z0 + 1, z1: b.z1 - 1 }, w = 5, i = { x0: o.x0 + w, x1: o.x1 - w, z0: o.z0 + w, z1: o.z1 - w }; wallP(o.x0, o.z0, o.x1, o.z0, HB, 5, c, dd); wallP(o.x1, o.z0, o.x1, o.z1, HB, 5, c, dd); wallP(o.x1, o.z1, o.x0, o.z1, HB, 5, c, dd); wallP(o.x0, o.z1, o.x0, o.z0, HB, 5, c); facade(o.x1, o.z0, o.x1, o.z1, HB, 4.7, .6, true); ring(o, i, 4.6, .36, r, false); B.slabs.flat(o.x0, o.z0, o.x1, o.z1, HB + .03, 6, WHITE); B.dirt.flat(i.x0 + 1, i.z0 + 1, i.x1 - 1, i.z1 - 1, HB + .07, 3, hex('#e9d7b2')); const nz = 14, nx = 6; for (let k = 0; k <= nx; k++) for (const Zc of [i.z0, i.z1]) column(lerp(i.x0, i.x1, k / nx), Zc, HB, 3.9, .25, 2); for (let k = 1; k < nz; k++) for (const Xc of [i.x0, i.x1]) column(Xc, lerp(i.z0, i.z1, k / nz), HB, 3.9, .25, 2); const m = (i.x0 + i.x1) / 2; B.stone.box(m - 6.5, i.z0 + 22, m + 6.5, i.z1 - 8, HB, HB + .35, 3, STONE); B.water.flat(m - 5.8, i.z0 + 22.7, m + 5.8, i.z1 - 8.7, HB + .37, 4, WHITE); for (const X of [i.x0 + 3, i.x1 - 3]) for (const Zc of [i.z0 + 5, i.z0 + 13]) tree('oak', X, Zc, .55); for (const s of [[o.x0, o.z0, o.x1, i.z0], [o.x0, i.z1, o.x1, o.z1], [i.x1, o.z0, o.x1, o.z1]]) block(...s, 5.6);
    }
    /* ---------- amphitheatre, south of the walls ---------- */
    { const ax = 176, az = 482, A0 = 60, B0 = 47, H = 17.5, N = 56, rot = .22; AT.amphi = [ax, az]; zone(ax, az); const W = (t, ka, kb, y) => { const x = Math.cos(t) * ka, z = Math.sin(t) * kb; return [ax + x * Math.cos(rot) - z * Math.sin(rot), y, az + x * Math.sin(rot) + z * Math.cos(rot)]; };
      const ringS = (g, a0, b0, a1, b1, y0, y1, col, s, up, n = 72) => { for (let i = 0; i < n; i++) { const t = i / n * 6.28318, u = (i + 1) / n * 6.28318, L = (a0 + b0) / 2 * 6.28318 / n / s, h = Math.hypot(a1 - a0, y1 - y0) / s, k = i % 9 === 0 && up ? mul(col, .78) : col; if (up) B[g].quad(W(t, a0, b0, y0), W(u, a0, b0, y0), W(u, a1, b1, y1), W(t, a1, b1, y1), [i * L, 0, i * L + L, 0, i * L + L, h, i * L, h], k); else B[g].quad(W(u, a0, b0, y0), W(t, a0, b0, y0), W(t, a1, b1, y1), W(u, a1, b1, y1), [i * L + L, 0, i * L, 0, i * L, h, i * L + L, h], k); } };
      const ra = 29, rb = 18; for (let i = 0; i < 64; i++) { const t = i / 64 * 6.28318, u = (i + 1) / 64 * 6.28318, c = W(0, 0, 0, .1), p = W(u, ra, rb, .1), q = W(t, ra, rb, .1); B.dirt.tri(c, p, q, [c[0] / 3, c[2] / 3, p[0] / 3, p[2] / 3, q[0] / 3, q[2] / 3], hex('#ffe9bf')); } ringS('stone', ra, rb, ra, rb, 0, 2.6, hex('#e8d9c0'), 3, true); const T = 24; for (let i = 0; i < T; i++) { const k0 = i / T, k1 = (i + 1) / T, a0 = lerp(ra, A0 - 6, k0), b0 = lerp(rb, B0 - 6, k0), a1 = lerp(ra, A0 - 6, k1), b1 = lerp(rb, B0 - 6, k1), y = 2.6 + i * .5, c = i % 9 === 8 ? hex('#bdb09a') : STONE; ringS('stone', a0, b0, a1, b1, y, y, c, 3, true); ringS('stone', a1, b1, a1, b1, y, y + .5, mul(c, .8), 3, true); }
      ringS('slabs', A0 - 6, B0 - 6, A0 - .6, B0 - .6, 14.6, 14.6, WHITE, 6, true); ringS('brick', A0 - 1, B0 - 1, A0 - 1, B0 - 1, 14.6, H, BR, 2.88, true); const per = []; let acc = 0; for (let i = 0; i < 2000; i++) { const t = i / 2000 * 6.28318; acc += Math.hypot(-Math.sin(t) * A0, Math.cos(t) * B0) * 6.28318 / 2000; per.push(acc); } const at = d => { let i = per.findIndex(v => v >= d); if (i < 0) i = 1999; return i / 2000 * 6.28318; }; const bw = acc / N, bay = extr(shapeWall(bw + .12, H, [[0, 0, bw * .6, 6.1, 1], [0, 8, bw * .55, 5, 1]]), 1, 8);
      for (let i = 0; i < N; i++) { const t = at((i + .5) * bw), p = W(t, A0 - .45, B0 - .45, 0), q = W(t + .001, A0 - .45, B0 - .45, 0), a = Math.atan2(q[2] - p[2], q[0] - p[0]); const nx = Math.sin(a), nz = -Math.cos(a), M = mat4(p[0] - nx * .5, 0, p[2] - nz * .5, Math.atan2(nx, nz)); B.brick.add(bay, M, 2.88, BR, V); const c = at((i + 1) * bw - 1e-3 > acc ? 0 : (i + 1) * bw - 1e-3), e = W(c, A0 + .25, B0 + .25, 0); column(e[0], e[2], 0, 6.6, .42, 0); column(e[0], e[2], 7.7, 5.6, .36, 0); }
      for (const [y, o] of [[6.7, .75], [13.4, .7], [17, .5]]) { ringS('stone', A0 + o, B0 + o, A0 + o, B0 + o, y, y + .6, STONE, 3, false); ringS('stone', A0 - 1, B0 - 1, A0 + o, B0 + o, y + .6, y + .6, STONE, 3, true); ringS('stone', A0 + o, B0 + o, A0 - .2, B0 - .2, y, y, STONE, 3, true); } ringS('brick', A0 - 5, B0 - 5, A0 - 5, B0 - 5, 0, 14.6, mul(BR, .55), 2.88, false); ringS('slabs', A0 - 5, B0 - 5, A0 - .6, B0 - .6, 7, 7, mul(WHITE, .7), 6, true); ringS('slabs', A0 - .6, B0 - .6, A0 - 5, B0 - 5, 6.95, 6.95, mul(WHITE, .5), 6, true); ringS('slabs', A0 - .6, B0 - .6, A0 - 5, B0 - 5, 14.55, 14.55, mul(WHITE, .5), 6, true);
      for (let z = -B0 - 14; z < B0 + 14; z++) for (let x = -A0 - 4; x < A0 + 4; x++) { const X = x * Math.cos(-rot) - z * Math.sin(-rot), Zc = x * Math.sin(-rot) + z * Math.cos(-rot), ko = Math.hypot(X / A0, Zc / B0), ki = Math.hypot(X / ra, Zc / rb); if (ko < 1 && ki > 1) block(ax + x, az + z, ax + x + 1, az + z + 1, ko > .97 ? H : 2.6 + clamp((Math.hypot(X, Zc) * (1 - 1 / ki)) / 26) * 12.5); }
    }
    await step('city', .87);

    /* ---------- outside: tombs, workshops towards the Dora, farms ---------- */
    const T = AT.terrain; const ground = (x, z) => T.height(x, z);
    const tomb = (x, z, rot, k) => { zone(x, z); const y = ground(x, z) - .15; withM(local(x, z, rot, y), W => { const c = tint(STONE);
      if (k === 0) { B.stone.box(-1.7, -1.4, 1.7, 1.4, 0, .5, 3, c); B.stone.box(-1.3, -1, 1.3, 1, .5, 2.6, 3, c); B.stone.box(-1.6, -1.3, 1.6, 1.3, 2.6, 2.95, 3, c); for (const s of [-1, 1]) B.stone.drum(s * 1.15, 0, .34, .34, 2.95, 3.35, 8, 3, c); opening(15, 0, 1, -1, 0, 1, 1.9, 1.1, .03); }
      else if (k === 1) { B.stone.box(-.5, -.16, .5, .16, 0, 2, 3, c); B.stone.tri([-.5, 2, .16], [.5, 2, .16], [0, 2.5, .16], [0, 0, .3, 0, .15, .2], c); B.stone.tri([.5, 2, -.16], [-.5, 2, -.16], [0, 2.5, -.16], [0, 0, .3, 0, .15, .2], c); }
      else if (k === 2) { B.stone.box(-4, -4, 4, 4, 0, 1, 3, c); B.stone.drum(0, 0, 3.6, 3.6, 1, 4.2, 24, 3, c, false); B.stone.drum(0, 0, 3.85, 3.85, 4.2, 4.7, 24, 3, c); B.green.drum(0, 0, 3.5, .5, 4.7, 7, 18, 4, hex('#76874a')); }
      else { B.stone.box(-2, -2, 2, 2, 0, 1.7, 3, c); B.brick.box(-1.7, -1.7, 1.7, 1.7, 1.7, 4.4, 2.88, BR); opening(12, 0, 1.7, -1, 0, 1.9, 1.5, 2.2, .04); for (const s of [-1, 1]) { const p = W(s * 1.45, 1.95); column(p[0], p[1], y + 1.7, 2.7, .17, 0); } B.stone.box(-2, -2, 2, 2.2, 4.4, 4.75, 3, c); B.stone.quad([-2.1, 4.75, 2.3], [2.1, 4.75, 2.3], [2.1, 4.75, -2.1], [-2.1, 4.75, -2.1], [0, 0, 1, 0, 1, 1, 0, 1], c); const e = [[-2.2, 4.75, 2.4], [2.2, 4.75, 2.4], [2.2, 4.75, -2.2], [-2.2, 4.75, -2.2]]; for (let i = 0; i < 4; i++) B.stone.tri(e[i], e[(i + 1) % 4], [0, 7.4, .1], [0, 0, 1.4, 0, .7, 1], c); }
    }); };
    for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, k = i === 4 ? 2 : i === 9 ? 2 : [0, 1, 1, 3, 1, 0][i % 6], d = 34 + (i >> 1) * 17 + R() * 5; tomb(-P.X - d, s * (11 + (k === 2 ? 5 : 0) + R() * 4), s > 0 ? Math.PI : 0, k); if (i % 3 === 0) tree('cypress', -P.X - d - 6, s * (13 + R() * 6), .8 + R() * .4, ground(-P.X - d, s * 14)); }
    for (let i = 0; i < 18; i++) { const s = i % 2 ? 1 : -1, k = i === 5 ? 2 : [1, 0, 3, 1, 1, 0][i % 6], d = 40 + (i >> 1) * 19 + R() * 5; tomb(P.X + d, s * (11 + (k === 2 ? 5 : 0) + R() * 3), s > 0 ? Math.PI : 0, k); if (i % 3 === 0) tree('cypress', P.X + d + 7, s * (14 + R() * 6), .8 + R() * .4, ground(P.X + d, s * 14)); }
    const lift = (x, z, fn) => { const y = ground(x, z), a = Object.keys(chunks).length; zone(x, z); const before = {}; for (const m of ['plaster', 'roof', 'open', 'wood', 'cloth', 'dirt', 'stone', 'mosaic', 'water', 'green']) before[m] = B[m].p.length; const c0 = out.cols.length, t0 = out.trees.length; fn(); for (const m in before) { const p = B[m].p; for (let i = before[m] + 1; i < p.length; i += 3) p[i] += y - .1; } for (let i = c0; i < out.cols.length; i++) out.cols[i][1] += y - .1; for (let i = t0; i < out.trees.length; i++) out.trees[i][2] += y - .1; };
    const farm = (x, z, w, d) => lift(x, z, () => { B.stone.box(x - w / 2 - .6, z - d / 2 - .6, x + w / 2 + .6, z + d / 2 + .6, -1.6, HB, 3, hex('#c4b8a4')); court(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 4.2 + R(), [1, 1, 1, 1], .1, { w: 6 }); if (R() < .7) house(x + w / 2 + 6, z - 8, x + w / 2 + 15, z + 10, 3.6, [1, 1, 1, 1], .1, 'gable'); out.smoke.push([x - w / 2 + 3, ground(x, z) + 7, z]); });
    for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, d = 46 + (i >> 1) * 25, w = 12 + R() * 8, x = cx + s * (9 + w / 2 + R() * 2), z = -P.Z - d; if (T.river(x, z).d < 60) continue; lift(x, z, () => { B.stone.box(x - w / 2 - .4, z - 9.4, x + w / 2 + .4, z + 9.4, -1.4, HB, 3, hex('#c4b8a4')); if (i % 5 === 2) court(x - w / 2, z - 9, x + w / 2, z + 9, 4.4, [1, 1, 1, 1], .3); else house(x - w / 2, z - 9, x + w / 2, z + 9, i % 3 ? 4 : 6.6, [1, 1, 1, 1], .35, R() < .4 ? 'hip' : 'gable'); }); if (i % 4 === 0) out.smoke.push([x, 8, z]); }
    out.farms = []; for (let i = 0; i < 400 && out.farms.length < 26; i++) { const x = (R() - .5) * 3600, z = (R() - .5) * 3600; if (Math.abs(x) < P.X + 110 && Math.abs(z) < P.Z + 110 || T.river(x, z).d < 130 || T.hill(x, z) > 6 || Math.abs(z) < 40 || Math.abs(x - cx) < 45 || Math.hypot(x - 176, z - 482) < 130 || out.farms.some(f => Math.hypot(f[0] - x, f[1] - z) < 260)) continue; out.farms.push([x, z]); farm(x, z, 22 + R() * 10, 22 + R() * 8); }
    /* bridge over the Dora */
    { const z = T.doraZ(cx), y = T.bridgeY; AT.bridge = [cx, z]; zone(cx, z); const L = 78, s = new THREE.Shape(), lv = T.doraY - 4 - y; s.moveTo(-L / 2, lv); const n = 5, bw = L / n; s.lineTo(-L / 2, -.1); s.lineTo(L / 2, -.1); s.lineTo(L / 2, lv); s.closePath(); for (let i = 0; i < n; i++) { const c = (i - 2) * bw, r = [4.9, 5.7, 6.3, 5.7, 4.9][i], p = new THREE.Path(); p.moveTo(c - r, lv + .4); p.lineTo(c - r, -1.2 - r); p.absarc(c, -1.2 - r, r, Math.PI, 0, true); p.lineTo(c + r, lv + .4); p.closePath(); s.holes.push(p); } const g = extr(s, 7.4, 12); g.translate(0, 0, -3.7); B.stone.add(g, mat4(cx, y, z, Math.PI / 2), 3, hex('#dccfb8'), V); G('paving', cx, z).flat(cx - 3.7, z - L / 2, cx + 3.7, z + L / 2, y + .02, 7, WHITE); for (const e of [-1, 1]) B.stone.box(cx + e * 3.7 - .25, z - L / 2, cx + e * 3.7 + .25, z + L / 2, y - .1, y + 1, 3, STONE); for (let i = 0; i < 4; i++) for (const e of [-1, 1]) B.stone.drum(cx + e * 3.9, z + (i - 1.5) * bw, 1.7, 1.2, T.doraY - 3, T.doraY + 3.4, 6, 3, hex('#d2c5ae')); }
    /* paved roads out of the gates */
    { const road = (x0, z0, x1, z1, w) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 9), dx = (x1 - x0) / L, dz = (z1 - z0) / L, nx = dz * w / 2, nz = -dx * w / 2; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, X0 = lerp(x0, x1, a), Z0 = lerp(z0, z1, a), X1 = lerp(x0, x1, b), Z1 = lerp(z0, z1, b), g = G('paving', X0, Z0), h = (x, z) => T.height(x, z) + .16, p = (X, Zc, s) => [X + nx * s, h(X, Zc), Zc + nz * s], A = p(X0, Z0, 1), Bq = p(X0, Z0, -1), C = p(X1, Z1, -1), D = p(X1, Z1, 1), uv = q => [q[0] / 7, -q[2] / 7]; g.quad(A, Bq, C, D, [...uv(A), ...uv(Bq), ...uv(C), ...uv(D)], WHITE); } }; const z = T.doraZ(cx); road(cx, -P.Z - 5, cx, z + 39, 6.4); road(cx, z - 39, cx, z - 420, 6); road(cx, P.Z + 5, cx, P.Z + 640, 6.4); road(-P.X - 5, 0, -P.X - 760, 0, 6.4); road(P.X + 5, 0, T.poX(0) - 92, 0, 6.4); }
    /* landing on the Po */
    { const x = T.poX(0) - 66; zone(x, 0); for (let i = -4; i <= 4; i++) for (const o of [-6, 0, 6, 12]) B.wood.drum(x + o + 6, i * 6, .2, .2, T.poY - 3, T.poY + 1.6, 6, 2, WOOD); B.wood.box(x - 8, -26, x + 20, 26, T.poY + 1.1, T.poY + 1.4, 2, WOOD); AT.port = [x + 6, 0]; }
    /* wells and fountains at some crossings */
    for (const [c, r] of [[2, 2], [7, 2], [3, 6], [7, 6], [5, 2], [1, 4], [6, 5], [5, 6]]) { const x = P.xs[c] + P.halfX(c) + .2, z = P.zs[r] + P.halfZ(r) - .2; zone(x, z); B.stone.box(x - 1, z - .8, x + 1, z + .8, 0, .95, 3, STONE, false); B.water.flat(x - .82, z - .62, x + .82, z + .62, .82, 4, WHITE); for (const s of [[x - 1, z - .8, x + 1, z - .62], [x - 1, z + .62, x + 1, z + .8], [x - 1, z - .8, x - .82, z + .8], [x + .82, z - .8, x + 1, z + .8]]) B.stone.flat(...s, .96, 3, STONE); B.stone.box(x - .25, z - 1, x + .25, z - .7, 0, 1.7, 3, STONE); }
    for (let c = 1; c < 9; c++) for (let r = 1; r < 8; r++) if (c === P.cardo || r === P.dec || R() < .4) { const x = P.xs[c] + P.halfX(c) + .3, z = P.zs[r] + P.halfZ(r) + .3; out.torches.push([x, 3, z]); }
    await step('city', .96);
    out.geo = {}; for (const k in chunks) if (chunks[k].p.length) { const m = k.split('|')[0]; (out.geo[m] = out.geo[m] || []).push(chunks[k].build(THREE)); delete chunks[k]; }
    await step('city', 1); return out;
  };
}
