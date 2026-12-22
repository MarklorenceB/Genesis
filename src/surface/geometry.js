import * as THREE from 'three';

/** Tiny mesh accumulator: every plant, tower, being and craft is assembled from swept rings. */
export class Builder {
  constructor() { this.p = []; this.n = []; this.u = []; this.k = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(p, n, u = 0, v = 0, k = this.tint || [0, 0, 0]) { this.p.push(...p); this.n.push(...n); this.u.push(u, v); this.k.push(...k); }
  /** f(s,t) -> [x,y,z]; normals by central difference */
  surface(nu, nv, f, k = [0, 0, 0], uvf = null, flip = false) {
    const b = this.count, e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const s = i / nu, t = j / nv, p = f(s, t);
      const a0 = f(s - e, t), a1 = f(s + e, t), b0 = f(s, Math.max(0, t - e)), b1 = f(s, Math.min(1, t + e));
      const A = [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]], B = [b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]];
      let n = [B[1] * A[2] - B[2] * A[1], B[2] * A[0] - B[0] * A[2], B[0] * A[1] - B[1] * A[0]]; const l = Math.hypot(...n) || 1; n = l < 1e-12 ? [0, 1, 0] : n.map(x => (flip ? -x : x) / l);
      const uv = uvf ? uvf(s, t) : [s, t]; this.vert(p, n, uv[0], uv[1], typeof k === 'function' ? k(s, t) : k);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i, c = a + nu + 1; this.i.push(a, c, a + 1, a + 1, c, c + 1); }
    return this;
  }
  tube(path, rad, nu, nv, k) {
    const up = [0.31, 0.11, 0.94];
    return this.surface(nu, nv, (s, t) => {
      const c = path(t), d = path(Math.min(1, t + .01)), d0 = path(Math.max(0, t - .01)); let T = [d[0] - d0[0], d[1] - d0[1], d[2] - d0[2]]; const l = Math.hypot(...T) || 1; T = T.map(x => x / l);
      let A = [T[1] * up[2] - T[2] * up[1], T[2] * up[0] - T[0] * up[2], T[0] * up[1] - T[1] * up[0]]; const la = Math.hypot(...A); A = A.map(x => x / la);
      const B = [T[1] * A[2] - T[2] * A[1], T[2] * A[0] - T[0] * A[2], T[0] * A[1] - T[1] * A[0]]; const a = -s * Math.PI * 2, r = rad(t);
      return [0, 1, 2].map(i => c[i] + (A[i] * Math.cos(a) + B[i] * Math.sin(a)) * r);
    }, k);
  }
  build(instanced = true) {
    const g = instanced ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 3)); g.setIndex(this.i); return g;
  }
}
export function rng(seed) { let s = seed % 2147483647 || 1; return () => (s = (s * 48271) % 2147483647) / 2147483647; }

/** Parasol tree: arcing limbs that each hold a shallow, ribbed dish up to the light. */
export function treeGeometry(seed, hi) {
  const r = rng(seed), b = new Builder(), limbs = hi ? 7 : 4, seg = hi ? 7 : 3;
  const lx = (r() - .5) * .28, lz = (r() - .5) * .28; const trunk = t => [lx * t * t, t * .62, lz * t * t];
  b.tube(trunk, t => .034 * (1 - t * .55) + .030 * Math.exp(-t * 14), seg, hi ? 8 : 3, [0, 0, 0]);
  for (let i = 0; i < limbs; i++) {
    const a = i / limbs * 6.283 + r() * .9, t0 = .34 + .62 * (i / limbs), o = trunk(t0), out = i === limbs - 1 ? .05 : .20 + r() * .26, up = .16 + r() * .34 + (i / limbs) * .18;
    const end = [o[0] + Math.cos(a) * out, o[1] + up, o[2] + Math.sin(a) * out];
    b.tube(t => [o[0] + (end[0] - o[0]) * Math.sin(t * 1.57), o[1] + (end[1] - o[1]) * (1 - Math.cos(t * 1.57)) * .75 + (end[1] - o[1]) * t * .25, o[2] + (end[2] - o[2]) * Math.sin(t * 1.57)], t => .017 * (1 - t * .62), hi ? 5 : 3, hi ? 6 : 2, [0, 0, 0]);
    const R = (.13 + r() * .16) * (hi ? 1 : 1.18), ribs = 7 + (r() * 5 | 0), tilt = (r() - .5) * .5, tz = (r() - .5) * .5, ph = r() * 6;
    b.surface(hi ? 26 : 9, hi ? 6 : 2, (s, t) => { const q = -s * 6.2832, rr = R * t * (1 + .09 * Math.cos(q * ribs) * t + .10 * Math.sin(q * 2 + ph) * t), x = Math.cos(q) * rr, z = Math.sin(q) * rr; return [end[0] + x, end[1] + .030 - .30 * R * t * t * t + .10 * R * Math.cos(q * ribs) * t * t * .35 + x * tilt + z * tz, end[2] + z]; }, [1, end[0], end[2]]);
  }
  return b.build();
}

/** The street plan. Blocks sit on a turned grid; the ground shader and the traffic use the same numbers. */
export const GRID = { a: .30, u: 9.2, v: 7.8, su: 1.35, sv: 1.0 };

const rect = (x, z, ox = 0, oz = 0) => [[ox - x, oz - z], [ox - x, oz + z], [ox + x, oz + z], [ox + x, oz - z]];
/** Flat-sided masonry. uv.x runs along the wall in footprint units; uv.y says what it is: 0 facade, 1 roof and plant, 2 mast, 3 lit crown. */
function wall(b, A, y0, B, y1, m = 0) {
  let u = 0; for (let i = 0; i < A.length; i++) {
    const j = (i + 1) % A.length, w = Math.hypot(A[j][0] - A[i][0], A[j][1] - A[i][1]), q = [[A[i][0], y0, A[i][1], u], [A[j][0], y0, A[j][1], u + w], [B[j][0], y1, B[j][1], u + w], [B[i][0], y1, B[i][1], u]];
    for (const t of [[0, 1, 2], [0, 2, 3]]) { const [P, Q, R] = t.map(k => q[k]), e = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], f = [R[0] - P[0], R[1] - P[1], R[2] - P[2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n); if (l < 1e-9) continue; n = n.map(x => x / l); const c = b.count; for (const v of [P, Q, R]) b.vert(v.slice(0, 3), n, v[3], m); b.i.push(c, c + 1, c + 2); }
    u += w;
  }
}
function lid(b, P, y, m = 1) { const c = b.count; for (const [x, z] of P) b.vert([x, y, z], [0, 1, 0], x, m); for (let i = 1; i < P.length - 1; i++) b.i.push(c, c + i, c + i + 1); }
const block = (b, P, y0, y1, m = 0) => { wall(b, P, y0, P, y1, m); lid(b, P, y1); };

/** Seven kinds of building. x/z are half a footprint, y in 0..1. */
export function towerGeometry(kind) {
  const b = new Builder();
  if (kind === 0) { const P = rect(.95, .62); block(b, P, 0, .955); wall(b, P, .955, P, .962, 3); block(b, rect(.55, .32, .1), .955, .985, 1); block(b, rect(.16, .16, -.62), .955, .972, 1); } // glass slab
  else if (kind === 1) { // the landmark: three tapering stages with the corners cut deeper at each
    const O = (k, c) => [[-1, -1 + c], [-1, 1 - c], [-1 + c, 1], [1 - c, 1], [1, 1 - c], [1, -1 + c], [1 - c, -1], [-1 + c, -1]].map(([x, z]) => [x * k, z * k]);
    wall(b, O(1, .06), 0, O(1, .06), .07); wall(b, O(.97, .06), .07, O(.90, .16), .36); lid(b, O(.90, .16), .36); wall(b, O(.84, .16), .36, O(.77, .28), .62); lid(b, O(.77, .28), .62); wall(b, O(.71, .28), .62, O(.62, .42), .80); wall(b, O(.62, .42), .80, O(.62, .42), .808, 3); lid(b, O(.62, .42), .803); block(b, rect(.34, .34), .80, .84, 1); const M = k => Array.from({ length: 6 }, (_, i) => [Math.cos(-i / 6 * 6.2832) * k, Math.sin(-i / 6 * 6.2832) * k]); wall(b, M(.13), .84, M(.09), .90, 2); wall(b, M(.07), .90, M(.012), 1, 2);
  } else if (kind === 2) { // stepped stone tower
    [[.98, .82, 0, .22], [.82, .68, .22, .52], [.64, .54, .52, .74], [.44, .40, .74, .86], [.28, .26, .86, .915]].forEach(([x, z, y0, y1]) => block(b, rect(x, z), y0, y1)); wall(b, rect(.20, .18), .915, rect(.05, .05), .955, 2); wall(b, rect(.035, .035), .955, rect(.008, .008), 1, 2);
  } else if (kind === 3) { // soft-cornered tower that narrows and turns
    const f = (s, t) => { const a = -s * 6.28318, c = Math.cos(a), n = Math.sin(a), r = (.95 - .36 * t * t) / Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(n), 4), .25); return [c * r, t * (.965 + .035 * Math.cos(a - .8)), n * r]; };
    b.surface(40, 26, f, [0, 0, 0], s => [s * 6.6, 0]); b.surface(40, 1, (s, t) => { const e = f(s, 1); return [e[0] * (1 - t), .93 + (e[1] - .93) * (1 - t), e[2] * (1 - t)]; }, [0, 0, 0], s => [s, 1]);
  } else if (kind === 4) { // round tower with a cut top
    const f = (s, t) => { const a = -s * 6.28318; return [Math.cos(a) * .92, t * (.95 + .05 * Math.cos(a)), Math.sin(a) * .92]; };
    b.surface(40, 2, f, [0, 0, 0], s => [s * 5.78, 0]); b.surface(40, 1, (s, t) => { const e = f(s, 1); return [e[0] * (1 - t), .95 + (e[1] - .95) * (1 - t), e[2] * (1 - t)]; }, [0, 0, 0], s => [s, 1]);
  } else if (kind === 5) { block(b, rect(.96, .78), 0, .90); block(b, rect(.30, .26, .38, .2), .90, 1, 1); block(b, rect(.16, .2, -.5, -.3), .90, .96, 1); } // low block
  else { block(b, rect(1, .92), 0, .07); block(b, rect(.44, .72, -.46), .07, .90); block(b, rect(.44, .72, .46, .06), .07, .975); wall(b, rect(.44, .72, .46, .06), .975, rect(.44, .72, .46, .06), .981, 3); block(b, rect(.10, .30), .07, .86, 1); block(b, rect(.2, .3, .46), .975, 1, 1); } // twin blocks round a shared core
  return b.build();
}

/** Six blocks left green, in street coordinates: middle and half size. The pond and paths are measured from the middle. */
export const PARK = { u: 23, v: 7.8, hu: 7.85, hv: 10.7, pond: [2.0, .6, 3.4, 2.7] };
export const pondAt = (x, y) => Math.hypot((x - PARK.pond[0]) / PARK.pond[2], (y - PARK.pond[1]) / PARK.pond[3]);
export const pathAt = (x, y) => Math.min(Math.abs(Math.hypot(x / 5.9, y / 8.6) - 1) * 6.5, Math.abs(x + 2.6 - 1.7 * Math.sin(y * .42 + .6)));

/** The bridge carries one street of the grid out over the strait. u runs west; deck height is shared with its traffic. */
export const BRIDGE = { v: 3.9, u0: -45, u1: -180, t0: -80, t1: -142, top: 25, w: .92 };
export const deckY = u => 4.45 + 3.2 * Math.sin(Math.PI * (u - BRIDGE.u0) / (BRIDGE.u1 - BRIDGE.u0));
/** World-space mesh. uv.x is the material (0 steel, 1 roadway, 2 cable, 3 concrete), uv.y the distance along; aK is the middle of a cable so thin ones can be kept a pixel wide. */
export function bridgeGeometry(C, ground) {
  const b = new Builder(), B = BRIDGE, ca = Math.cos(GRID.a), sa = Math.sin(GRID.a), W = (u, v, y) => [C.x + ca * u - sa * v, y, C.z + sa * u + ca * v];
  const box = (u0, u1, v0, v1, y0, y1, m, yb = 0) => { // yb lifts the far end, for a deck that climbs
    const P = [[u0, y0, v0], [u1, y0 + yb, v0], [u1, y0 + yb, v1], [u0, y0, v1], [u0, y1, v0], [u1, y1 + yb, v0], [u1, y1 + yb, v1], [u0, y1, v1]].map(([u, y, v]) => W(u, v, y)), mid = P.reduce((a, p) => a.map((x, i) => x + p[i] / 8), [0, 0, 0]);
    for (const [f, top] of [[[0, 1, 5, 4]], [[1, 2, 6, 5]], [[2, 3, 7, 6]], [[3, 0, 4, 7]], [[4, 5, 6, 7], 1], [[0, 3, 2, 1]]]) { const q = f.map(i => P[i]), e = q[1].map((x, i) => x - q[0][i]), g = q[2].map((x, i) => x - q[0][i]); let n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]; const l = Math.hypot(...n) || 1, s = n.reduce((a, x, i) => a + x * (q[0][i] - mid[i]), 0) < 0 ? -1 : 1; n = n.map(x => x / l * s); const c = b.count; q.forEach((p, i) => b.vert(p, n, m === 1 && !top ? 0 : m, [u0, u1, u1, u0][f[i] % 4], p)); b.i.push(c, c + 1, c + 2, c, c + 2, c + 3); }
  };
  const cable = (f, r, n, m2 = 2) => { for (let i = 0; i < n; i++) { const p = f(i / n), q = f((i + 1) / n), A = W(...p), D = W(...q), d = D.map((x, k) => x - A[k]), l = Math.hypot(...d), T = d.map(x => x / l), S = Math.abs(T[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let X = [T[1] * S[2] - T[2] * S[1], T[2] * S[0] - T[0] * S[2], T[0] * S[1] - T[1] * S[0]]; const lx = Math.hypot(...X); X = X.map(x => x / lx); const Y = [T[1] * X[2] - T[2] * X[1], T[2] * X[0] - T[0] * X[2], T[0] * X[1] - T[1] * X[0]], c = b.count; for (const [E, u] of [[A, p[0]], [D, q[0]]]) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, N = X.map((x, j) => x * Math.cos(a) + Y[j] * Math.sin(a)); b.vert(E.map((x, j) => x + N[j] * r), N, m2, u, E); } for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; b.i.push(c + k, c + m, c + 4 + k, c + m, c + 4 + m, c + 4 + k); } } };
  for (let u = B.u0; u > B.u1; u -= 3) { const y = deckY(u), y2 = deckY(u - 3); box(u, u - 3, B.v - B.w, B.v + B.w, y - .30, y, 1, y2 - y); for (const e of [-1, 1]) box(u, u - 3, B.v + e * (B.w + .06) - .05, B.v + e * (B.w + .06) + .05, y - .42, y + .13, 0, y2 - y); }
  for (const u of [B.t0, B.t1]) {
    box(u + 1.7, u - 1.7, B.v - 2.1, B.v + 2.1, -14, 1.3, 3);
    for (const e of [-1, 1]) { const v = B.v + e * 1.28; box(u + .62, u - .62, v - .34, v + .34, 1.3, 11, 0); box(u + .50, u - .50, v - .28, v + .28, 11, 18, 0); box(u + .40, u - .40, v - .23, v + .23, 18, B.top, 0); }
    for (const [y, h] of [[4.6, .7], [11, .9], [15, .7], [18.6, .7], [21.8, .6], [B.top - .5, .8]]) box(u + .34, u - .34, B.v - 1.1, B.v + 1.1, y, y + h, 0);
  }
  for (let u = B.u0 - 6; u > B.t0 + 8; u -= 8) box(u + .35, u - .35, B.v - .8, B.v + .8, -14, deckY(u) - .3, 3); for (let u = B.t1 - 9; u > B.u1 + 2; u -= 8) box(u + .35, u - .35, B.v - .8, B.v + .8, -14, deckY(u) - .3, 3);
  const mid = (B.t0 + B.t1) / 2, half = (B.t0 - B.t1) / 2, sag = u => { const y0 = deckY(mid) + .9, k = (u - mid) / half; return y0 + (B.top - y0) * k * k; }, a0 = B.u0 - 6, a1 = B.u1 + 6;
  const back = (u, t, a) => { const k = (u - t) / (a - t); return B.top + (deckY(a) - B.top) * k - 3.2 * Math.sin(Math.PI * k) * .8; };
  for (const e of [-1, 1]) { const v = B.v + e * 1.28; cable(t => { const u = B.t0 + (B.t1 - B.t0) * t; return [u, v, sag(u)]; }, .10, 40); cable(t => { const u = B.t0 + (a0 - B.t0) * t; return [u, v, back(u, B.t0, a0)]; }, .10, 16); cable(t => { const u = B.t1 + (a1 - B.t1) * t; return [u, v, back(u, B.t1, a1)]; }, .10, 16);
    for (let u = a0 - 2.4; u > a1; u -= 2.4) { if (Math.abs(u - B.t0) < .9 || Math.abs(u - B.t1) < .9) continue; const y = u > B.t0 ? back(u, B.t0, a0) : u < B.t1 ? back(u, B.t1, a1) : sag(u); if (y > deckY(u) + .3) cable(t => [u, v, deckY(u) + (y - deckY(u)) * t], .024, 1, 2.3); } }
  // piers on the south shore, in world axes
  const P = (x0, x1, z0, z1, y0, y1) => { const c0 = b.count; for (const [q, n] of [[[[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]], [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]], [[[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]], [[[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]]]) { const c = b.count; q.forEach(p => b.vert(p, n, 3, 0, p)); b.i.push(c, c + 1, c + 2, c, c + 2, c + 3); } return c0; };
  for (const [x, z] of PIERS) P(x - .55, x + .55, z - 14, z, -3, .62); P(-20, 9, -112.4, -111.2, -3, .66);
  return b.build(false);
}
export const PIERS = [[-17, -99], [-8, -97.5], [2, -98.5]];

/** Boats. z is forward, x is beam, y=0 the waterline. aK is paint; uv.y says 0 plain, 1 windows, 2 sailcloth, 3 lamp. */
export function boatGeometry(kind) {
  const b = new Builder(), hull = (w, l, y0, y1, bow, c, deck) => { const P = k => [[-w * k, -l], [-w * k, l * bow], [-w * .55 * k, l * (bow + (1 - bow) * .62)], [0, l * (.94 + .06 * k)], [w * .55 * k, l * (bow + (1 - bow) * .62)], [w * k, l * bow], [w * k, -l]]; b.tint = c; wall(b, P(.80), y0, P(1), y1); b.tint = deck; lid(b, P(1), y1 - .01, 0); }, cab = (x, z, ox, oz, y0, y1, c, m = 1) => { b.tint = c; wall(b, rect(x, z, ox, oz), y0, rect(x, z, ox, oz), y1, m); lid(b, rect(x, z, ox, oz), y1, 0); }, lamp = (x, y, z, c) => { b.tint = c; wall(b, rect(.03, .03, x, z), y, rect(.03, .03, x, z), y + .06, 3); };
  const white = [.72, .72, .70], wood = [.30, .19, .11];
  if (kind === 0) { // container ship
    hull(.92, 6.4, -.3, .62, .72, [.05, .075, .13], [.22, .10, .08]); b.tint = [.36, .05, .035]; const r = rng(41), C = [[.46, .10, .06], [.07, .17, .34], [.55, .33, .07], [.10, .28, .20], [.42, .42, .42], [.30, .07, .07], [.12, .30, .42]];
    for (let i = 0; i < 9; i++) for (let j = -2; j <= 2; j++) { const n = 2 + (r() * 3 | 0); for (let k = 0; k < n; k++) cab(.165, .50, j * .345, 4.1 - i * 1.06, .62 + k * .19, .80 + k * .19, C[(r() * 7) | 0], 0); }
    cab(.80, .36, 0, -5.5, .62, 1.75, white); cab(.98, .22, 0, -5.45, 1.75, 1.95, white); cab(.16, .2, 0, -6.0, .62, 2.1, [.36, .05, .035], 0); lamp(0, 2.2, -5.4, [1, .95, .85]); lamp(0, .9, 6.0, [1, .95, .85]); lamp(-.95, 1.8, -5.3, [1, .05, .02]); lamp(.95, 1.8, -5.3, [.05, 1, .3]);
  } else if (kind === 1) { hull(.52, 1.75, -.15, .24, .5, [.04, .10, .19], [.4, .4, .4]); cab(.47, 1.35, 0, -.22, .24, .50, white); cab(.40, 1.05, 0, -.25, .50, .74, white); cab(.27, .22, 0, .55, .74, .90, white); cab(.10, .14, 0, -.6, .74, .98, [.50, .13, .05], 0); lamp(0, 1.0, .5, [1, .95, .85]); lamp(-.5, .5, .9, [1, .05, .02]); lamp(.5, .5, .9, [.05, 1, .3]); } // ferry
  else if (kind === 2) { hull(.15, .60, -.06, .11, .1, white, wood); b.tint = [.35, .35, .36]; wall(b, rect(.012, .012, 0, .08), .1, rect(.008, .008, 0, .08), 1.72); cab(.08, .16, 0, -.08, .11, .17, white, 0);
    const sail = (A, B, C, bel) => b.surface(6, 8, (s, t) => { const z = (A[1] + (C[1] - A[1]) * t) * (1 - s) + (B[1] + (C[1] - B[1]) * t) * s, y = A[0] + (C[0] - A[0]) * t; return [bel * Math.sin(Math.PI * s) * (1 - t * .7), y, z]; }, [.86, .84, .79], () => [0, 2]); sail([.24, .07], [.24, -.56], [1.68, .07], .10); sail([.18, .57], [.20, .02], [1.42, .10], .12); lamp(0, 1.74, .08, [1, .95, .85]); } // sloop
  else { hull(.17, .56, -.06, .15, .15, white, wood); cab(.12, .20, 0, -.08, .15, .30, white); cab(.10, .12, 0, -.12, .30, .38, white, 0); lamp(0, .42, -.1, [1, .95, .85]); lamp(-.15, .2, .25, [1, .05, .02]); lamp(.15, .2, .25, [.05, 1, .3]); } // motorboat
  return b.build();
}

/** The people of the shore: tall, robed, long-necked. */
export function beingGeometry() {
  const b = new Builder();
  // one unbroken line from hem to crown: robe, narrow waist, shoulders, long neck, swept-back head
  const K = [[0, .118], [.03, .104], [.18, .076], [.38, .054], [.52, .047], [.64, .058], [.70, .060], [.745, .040], [.78, .0205], [.835, .0175], [.865, .027], [.905, .0375], [.945, .036], [.98, .022], [1, .001]];
  const prof = t => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const [a, A] = K[i], [b, B] = K[i + 1]; let k = Math.min(1, (t - a) / (b - a)); const P = K[Math.max(0, i - 1)], N = K[Math.min(K.length - 1, i + 2)]; const m0 = (B - P[1]) / (b - P[0] || 1) * (b - a), m1 = (N[1] - A) / (N[0] - a || 1) * (b - a), k2 = k * k, k3 = k2 * k; return Math.max(.0008, (2 * k3 - 3 * k2 + 1) * A + (k3 - 2 * k2 + k) * m0 + (3 * k2 - 2 * k3) * B + (k3 - k2) * m1); };
  b.surface(18, 46, (s, t) => { const a = -s * 6.2832, robe = Math.max(0, 1 - t / .62), fold = 1 + .13 * Math.cos(a * 7 + t * 3) * robe * robe, r = prof(t) * fold, sh = Math.exp(-Math.pow((t - .68) / .06, 2)), hd = Math.max(0, (t - .85) / .15); return [Math.cos(a) * r * (1 + .42 * sh), t, Math.sin(a) * r * (.86 + .45 * hd) - .012 * t - .055 * hd * hd + .012 * Math.exp(-Math.pow((t - .88) / .03, 2))]; });
  for (const sx of [-1, 1]) { // arms folded forward; eyes flagged by uv.x>1.5
    b.tube(t => [sx * (.062 + .030 * Math.sin(t * 3.0) - .05 * t * t), .685 - .27 * Math.sin(t * 1.5), .004 + .085 * t * t], t => .0125 - .006 * t, 6, 7, [0, 0, 0]);
    b.surface(6, 4, (s, t) => { const a = -s * 6.2832, e = Math.sin(t * 3.14159); return [sx * .0155 + Math.cos(a) * e * .0036, .902 - Math.cos(t * 3.14159) * .0055, .034 + Math.sin(a) * e * .004]; }, [0, 0, 0], () => [2, 0]);
  }
  return b.build();
}

export function shipGeometry() { // manta-like craft
  const b = new Builder();
  const top = sgn => (s, t) => { const x = (s * 2 - 1), ax = Math.abs(x), z0 = -.80 + .55 * Math.pow(ax, 1.3) - .10 * Math.exp(-ax * ax * 60), z1 = .92 - 1.12 * Math.pow(ax, .82); const z = z0 + (z1 - z0) * t; const th = .115 * Math.pow(1 - ax, 1.25) * Math.sin(Math.PI * Math.pow(t, .75)) + .10 * Math.exp(-x * x * 55) * Math.sin(Math.PI * Math.pow(t, .85)); return [x, sgn * th * (sgn > 0 ? 1 : .55) + .20 * ax * ax, z]; };
  b.surface(28, 12, top(1), [0, 0, 0], null, true); b.surface(28, 12, top(-1), [0, 0, 0]); return b.build();
}

export function polarGrid(na, nr) {
  const p = new Float32Array((na + 1) * (nr + 1) * 3), idx = new Uint32Array(na * nr * 6); let k = 0;
  for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) { p[k++] = i / na - .5; p[k++] = j / nr; p[k++] = 0; }
  k = 0; for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const a = j * (na + 1) + i, c = a + na + 1; idx[k++] = a; idx[k++] = a + 1; idx[k++] = c; idx[k++] = a + 1; idx[k++] = c + 1; idx[k++] = c; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
