import * as THREE from 'three';
import { Pass, rt, fsMaterial, fsTriangle, cameraUniforms, updateCameraUniforms } from '../core/pass.js';
import { WORLD, atmo } from '../core/bake.js';
import { starPoints } from '../core/stars.js';
import { CITY, FIRE } from '../space/particles.js';
import { paths } from '../core/timeline.js';
import * as SH from './shaders.js';
import { treeGeometry, towerGeometry, beingGeometry, shipGeometry, polarGrid, rng, GRID, PARK, PIERS, pondAt, pathAt, bridgeGeometry, boatGeometry } from './geometry.js';

const V = v => ({ value: v }), v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const WN = 46;

// Same atmosphere as the shader, integrated on the CPU for the colour of direct light.
function sunTransmittance(alt, mu) {
  const RG = 6360, RT = 6460, bR = [7e-3, 13.2e-3, 27e-3], bO = [1.1e-3, 1.9e-3, .16e-3], bM = 5e-3; const r = RG + Math.max(alt, .02);
  const hz = -Math.sqrt(Math.max(0, 1 - RG * RG / (r * r))); const vis = THREE.MathUtils.smoothstep(mu, hz - .006, hz + .014); const m = Math.max(mu, hz + .0005);
  const d = -r * m + Math.sqrt(Math.max(0, r * r * (m * m - 1) + RT * RT)); const od = [0, 0, 0], N = 40, ds = d / N;
  for (let i = 0; i < N; i++) { const s = (i + .5) * ds, h = Math.sqrt(r * r + s * s + 2 * r * m * s) - RG; const a = Math.exp(-h / 8), b = Math.exp(-h / 1.3), c = Math.max(0, 1 - Math.abs(h - 25) / 15); for (let k = 0; k < 3; k++) od[k] += (bR[k] * a + bM * b + bO[k] * c) * ds; }
  return od.map(x => Math.exp(-x) * vis);
}

export class Surface {
  constructor(renderer, baked, q, particles) {
    this.q = q; this.baked = baked; this.particles = particles;
    FIRE.y = baked.heightAt(FIRE.x, FIRE.z) + .01; CITY.y = 3;
    this.camera = new THREE.PerspectiveCamera(40, 1, .03, 3200); this.mirror = new THREE.PerspectiveCamera(40, 1, .03, 3200);
    this.cu = cameraUniforms(); this.mu = cameraUniforms();
    this.sky = rt(256, 128, { wrapS: THREE.RepeatWrapping }); this.sky.texture.wrapS = THREE.RepeatWrapping; this.amb = rt(4, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.shadow = rt(512, 512, { type: THREE.FloatType }); this.ocean = rt(256, 256, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });

    const U = this.U = {
      tSky: V(this.sky.texture), tAmb: V(this.amb.texture), tH: V(baked.height), tN: V(baked.normal), tShadow: V(this.shadow.texture), tTile: V(baked.tile), tOc: V(this.ocean.texture), tN3: V(baked.noise3), tTr: V(baked.transmittance), tRefl: V(null),
      uSunI: V(1), uKeyDir: V(v3(0, 1, 0)), uKeyCol: V(v3(1, 1, 1)), uSun: V(v3(0, 1, 0)), uSunCol: V(v3()), uFireP: V(FIRE), uCityP: V(CITY), uFogCol: V(v3()), uT: V(0), uFire: V(0), uGlow: V(0), uFogD: V(.001), uFogH: V(12), uHaze: V(.0004),
      uGrow: V(0), uLumen: V(0), uHouse: V(0), uCity: V(0), uWin: V(1), uTraffic: V(0), uElev: V(0), uLaunch: V(0), uCrowd: V(0), uLook: V(0), uWave: V(1), uFrame: V(0), uStarI: V(1), uRingI: V(1), uNight: V(0), uCloud: V(0), uCovr: V(.6), uBoat: V(Array.from({ length: 10 }, () => new THREE.Vector4())), uSail: V(0),
      uYaw: V(0), uSpread: V(1.5), uBack: V(3), uFar: V(1900), uGridC: V(v3()), uFwd: V(v3()), uReflVP: V(new THREE.Matrix4()), uAlt: V(.1),
    };
    const pass = (fs, u = {}) => { const p = new Pass(fs, { ...U, ...u }); return p; };
    this.pSky = pass(SH.skyLutFS); this.pAmb = pass(SH.ambFS); this.pShadow = pass(SH.shadowFS);
    const r = rng(11), W = []; for (let i = 0; i < WN; i++) { let kx, ky, k; do { const m = 1 + Math.pow(r(), 1.7) * 21, a = (r() + r() + r() - 1.5) * 1.35 + 2.2; kx = Math.round(Math.cos(a) * m); ky = Math.round(Math.sin(a) * m); k = Math.hypot(kx, ky); } while (k < 1); W.push(new THREE.Vector4(kx, ky, .056 * Math.pow(k, -1.28), r() * 6.283)); }
    this.pOcean = pass(SH.oceanFS.replaceAll('WN', WN), { uW: V(W) });

    // Two sets of camera-dependent uniforms: the eye and its mirror below the water.
    this.eye = { ...U, ...this.cu, uRefl: V(0) }; this.mir = { ...U, ...this.mu, uRefl: V(1) };
    this.scene = new THREE.Scene(); this.reflScene = new THREE.Scene();
    const add = (geo, vs, fs, { reflect = true, side = THREE.FrontSide, extra = {}, order = 0, blend = null } = {}) => {
      const mk = u => { const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { ...u, ...extra }, side, ...(blend || {}) }); const k = new THREE.Mesh(geo, m); k.frustumCulled = false; k.renderOrder = order; return k; };
      const o = { a: mk(this.eye), b: reflect ? mk(this.mir) : null }; this.scene.add(o.a); if (o.b) this.reflScene.add(o.b);
      o.show = v => { o.a.visible = v; if (o.b) o.b.visible = v; }; return o;
    };
    const mkSky = u => { const m = fsMaterial(SH.skyFS, u, { depthTest: true, depthFunc: THREE.LessEqualDepth }); const k = new THREE.Mesh(fsTriangle, m); k.frustumCulled = false; k.renderOrder = 20; return k; };
    this.scene.add(mkSky(this.eye)); this.reflScene.add(mkSky(this.mir));

    const RG = `vec3 N=normalize(vec3(.34,.52,.80));float dn=dot(d,N);float tr=-N.y/dn;if(d.y<.0)c*=0.;else{if(tr>0.){float r=length(vec3(0.,1.,0.)+d*tr);c*=1.-.88*smoothstep(1.42,1.50,r)*smoothstep(2.45,2.38,r);}c*=texture(tTr,tUv(RG+.05,max(d.y,.002))).rgb;}`;
    this.starPts = [this.eye, this.mir].map(u => { const p = starPoints(q.stars, { ...u, uPxH: V(900) }, { declare: atmo + 'uniform sampler2D tTr;', atmosphere: RG }); p.renderOrder = 21; return p; }); this.scene.add(this.starPts[0]); this.reflScene.add(this.starPts[1]);
    const [na, nr] = q.grid; const g = polarGrid(na, nr), gl = polarGrid(na >> 1, nr >> 1), gw = polarGrid(na * .7 | 0, nr * .7 | 0);
    this.terrain = add(g, SH.terrainVS, SH.terrainFS, { side: THREE.DoubleSide }); this.terrain.b.geometry = gl;
    this.water = add(gw, SH.waterVS, SH.waterFS, { reflect: false, side: THREE.DoubleSide });
    this.placeLife(add); this.placeCity(add);

    // additive things drawn after the fog
    this.overlay = new THREE.Scene();
    const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide };
    const quad = new THREE.PlaneGeometry(2, 2);
    this.fire = add(quad, SH.fireVS, SH.fireFS, { reflect: false, order: 30, blend: ADD, extra: { uS: V(1) } });
    this.beam = add(quad, SH.beamVS, SH.beamFS, { order: 30, blend: ADD });

    this.volMat = new Pass(SH.volFS.replace('CSTEPS', q.cloud).replace('FSTEPS', q.fog), { ...this.eye, tDepth: V(null) });
    this.lastKey = v3(9, 9, 9); this.tmp = v3();
  }

  placeLife(add) {
    const H = this.baked.heightAt, q = this.q; const inst = (geo, list) => { const g = geo; const A = new Float32Array(list.length * 4), B = new Float32Array(list.length * 4); list.forEach((e, i) => { A.set(e.slice(0, 4), i * 4); B.set(e.slice(4, 8), i * 4); }); g.setAttribute('aI', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aJ', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = list.length; return g; };
    this.inst = inst;
    const r = rng(77), ok = (x, z) => { const h = H(x, z), e = 1.6; const s = Math.hypot(H(x + e, z) - H(x - e, z), H(x, z + e) - H(x, z - e)) / (2 * e); return h > .85 && h < 62 && s < .72 ? h : 0; };
    const near = [[], [], []];
    // composed framing trees, then a scattered grove
    const placed = [[-3.1, 17.6, 2.5], [4.6, 15.6, 2.1], [-6.6, 22.5, 3.3], [7.8, 21.5, 3.0], [-9.5, 14.5, 2.4], [11.5, 12.5, 2.0], [-13.5, 19.5, 3.4], [15.5, 18.5, 3.2], [3.0, 31, 3], [-3.2, 34, 3.2]];
    placed.forEach(([x, z, s], i) => near[i % 3].push([x, H(x, z) - .03, z, s, r() * .5, r() * 6.28, r(), 0]));
    for (let i = 0; i < 2600 && near[0].length + near[1].length + near[2].length < q.trees[0]; i++) { const x = (r() - .5) * 130, z = 4 + r() * 78; if (Math.hypot(x - 1, z - 21) < 5.5 || (Math.abs(x - 1.2) < 2.2 && z < 32 && z > 5)) continue; const h = ok(x, z); if (h) near[i % 3].push([x, h - .03, z, 1.2 + r() * r() * 2.6, r(), r() * 6.28, r(), 0]); }
    this.treesNear = near.map((l, i) => add(inst(treeGeometry(5 + i * 13, true), l), SH.treeVS, SH.treeFS, { side: THREE.DoubleSide }));
    const far = [[], []]; let guard = 0; const total = q.trees[1];
    while (far[0].length + far[1].length < total && guard++ < total * 9) { const a = r() * 6.283, d = 50 + Math.pow(r(), .75) * 420, x = Math.cos(a) * d, z = -60 + Math.sin(a) * d; const h = ok(x, z); if (!h || (Math.hypot(x, z + 150) < 70) || Math.hypot(x, z - 20) < 62) continue; const c = Math.sin(x * .05) * Math.cos(z * .043) + Math.sin(x * .013 + z * .017); if (c < -.5 + r() * .7) continue; far[guard & 1].push([x, h - .05, z, 1.6 + r() * 2.4, r(), r() * 6.28, r(), 0]); }
    // the piece of forest the city will leave standing
    { const c = Math.cos(GRID.a), s = Math.sin(GRID.a), R = rng(909); for (let i = 0; i < 1500 && i >= 0; i++) { const x = (R() * 2 - 1) * (PARK.hu - .5), y = (R() * 2 - 1) * (PARK.hv - .5), k = R(), clump = Math.sin(x * .9 + 1) * Math.cos(y * .7) + .55; if (pondAt(x, y) < 1.22 || pathAt(x, y) < .48 || k > .24 + .22 * clump) continue; const u = PARK.u + x, v = PARK.v + y, X = CITY.x + c * u - s * v, Z = CITY.z + s * u + c * v; far[i & 1].push([X, H(X, Z) - .03, Z, .75 + R() * .75, R() * .5, R() * 6.28, R(), 0]); } }
    this.treesFar = far.map((l, i) => add(inst(treeGeometry(31 + i * 7, false), l), SH.treeVS, SH.treeFS, { side: THREE.DoubleSide, reflect: false }));

    const n = q.grass, seg = 5, gp = [], gi = []; for (let i = 0; i <= seg; i++) { const y = i / seg; gp.push(-1, y, 0, 1, y, 0); if (i < seg) { const a = i * 2; gi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const gg = new THREE.InstancedBufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setIndex(gi); const R = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) R[i] = r(); gg.setAttribute('aR', new THREE.InstancedBufferAttribute(R, 4)); gg.instanceCount = n;
    this.grass = add(gg, SH.grassVS.replace(/uBox/g, '12.'), SH.grassFS, { reflect: false, side: THREE.DoubleSide });

    // A family around the first fire, and later a crowd along the shore watching the ships go.
    const B = []; const F = FIRE; const ring = [[-2.75, .43, .29], [-2.20, .46, .32], [-1.15, .50, .28], [-.62, .56, .30], [.52, .50, .21], [.80, .44, .17], [3.55, .50, .32], [2.55, .56, .29], [1.45, .60, .31]];
    ring.forEach(([a, d, s], i) => { const x = F.x + Math.sin(a) * d, z = F.z + Math.cos(a) * d * .9; B.push([x, H(x, z) + .004, z, s, 0, Math.atan2(F.x - x, F.z - z) + (r() - .5) * .4, r(), 0]); });
    for (let i = 0; i < 90; i++) { const x = -9 + r() * 20, z = 12.4 + r() * 5.5 + Math.abs(x) * .10; const h = H(x, z); if (h < .25 || Math.abs(x - .8) < .28) continue; B.push([x, h, z, .17 + r() * .075, .12 + r() * .85, Math.PI + (r() - .5) * .9, r(), 0]); }
    this.beings = add(inst(beingGeometry(), B), SH.beingVS, SH.beingFS, { side: THREE.DoubleSide });
  }

  placeCity(add) {
    const H = this.baked.heightAt, r = rng(2024), L = [[], [], [], [], [], [], []], C = CITY, G = GRID, ca = Math.cos(G.a), sa = Math.sin(G.a), K = new Float32Array(8), way = [];
    for (let t = 212.5; t < 227.5; t += .08) { paths.surface(t, K); way.push([K[0], K[1], K[2]]); }
    // u,v are street-grid coordinates; the camera's own route is kept clear
    let green = false, view = 0; const put = (k, u, v, rad, h, b, q = 0, tw = 0) => {
      if (green) return;
      const x = C.x + ca * u - sa * v, z = C.z + sa * u + ca * v; let y = 1e9; for (const [i, j] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) y = Math.min(y, H(x + i * rad * .8, z + j * rad * .8)); if (y < .75) return;
      if (k !== 1) for (const p of way) if (Math.hypot(p[0] - x, p[2] - z) < rad * 1.45 + 3.2) h = Math.min(h, p[1] - 5); if (view) h = Math.min(h, view); if (h < 1) return; L[k].push([x, y, z, rad, b, G.a + q * Math.PI / 2, h, tw]);
    };
    put(1, 0, 0, 3.35, 104, .50);
    for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
      if (!i && !j) continue; green = (i === 2 || i === 3) && j >= 0 && j <= 2; view = i >= 2 && i <= 3 && j >= 3 ? 4.5 : i === 4 && j >= 1 ? 9 : 0; const u = i * G.u, v = j * G.v, d = Math.hypot(u, v), d2 = Math.hypot(u - 25, v + 5), tall = 7 + 50 * Math.exp(-d * d / 620) + 24 * Math.exp(-d2 * d2 / 170), b = .06 + .50 * Math.min(1, d / 62) + r() * .16; const x = C.x + ca * u - sa * v, z = C.z + sa * u + ca * v, flat = H(x, z) > 3.4;
      if (flat && tall > 13) {
        const w = r(); if (w < .34) { const k = [0, 2, 3, 4, 6, 3][(r() * 6) | 0]; put(k, u, v, k === 0 ? 3.1 : 2.7, tall * (.72 + .42 * r()), b, 0, k === 3 ? .5 + r() * .9 : 0); }
        else if (w < .82) for (const e of [-1, 1]) { const k = [0, 0, 2, 4, 5, 6][(r() * 6) | 0], slab = k === 0 || k === 6; put(k, u + e * 1.66, v, slab ? 2.2 : 1.45, tall * (.40 + .55 * r()) * (k === 5 ? .5 : 1), b + r() * .05, slab ? 1 : 0); }
        else for (const e of [-1, 1]) for (const f of [-1, 1]) put([5, 0, 2, 5][(r() * 4) | 0], u + e * 1.66, v + f * 1.46, 1.34, tall * (.18 + .30 * r()), b + r() * .05);
      } else for (let m = -1; m <= 1; m++) for (const f of [-1, 1]) if (r() > .12) put(d < 42 && r() < .1 ? 0 : 5, u + m * 2.15, v + f * 1.45, .86 + r() * .16, 1.5 + r() * r() * 5.5, b + r() * .08, r() < .5 ? 0 : 2);
    }
    green = false; view = 0;
    // small towns along the far shores
    for (let i = 0; i < 900 && L[5].length < 760; i++) { const x = (r() - .5) * 330, z = 20 - r() * 170, h = H(x, z); if (h < .6 || h > 16 || Math.hypot(x, z + 150) < 75 || (Math.abs(x) < 45 && z > -8)) continue; const s = .42 + r() * .5; L[5].push([x, h, z, s, .25 + r() * .5, G.a + (r() * 4 | 0) * 1.5708 + (r() - .5) * .3, .9 + r() * 1.5, 0]); }
    this.towers = L.map((l, k) => add(this.inst(towerGeometry(k), l), SH.towerVS, SH.towerFS, { side: THREE.DoubleSide }));
    this.towerCount = L.reduce((a, l) => a + l.length, 0);

    this.bridge = add(bridgeGeometry(C, H), SH.bridgeVS, SH.bridgeFS, { side: THREE.DoubleSide });
    this.placeBoats(add);

    const N = 9, sg = shipGeometry(); this.shipN = N; this.shipA = ['aA', 'aB', 'aC'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); sg.setAttribute(k, a); return a; }); sg.instanceCount = N;
    this.ships = add(sg, SH.shipVS, SH.shipFS, { side: THREE.DoubleSide }); const s = rng(5); this.shipP = Array.from({ length: N }, (_, i) => ({ R: 44 + s() * 60, y: 34 + s() * 46, p: s() * 6.28, v: (s() > .5 ? 1 : -1) * (1.5 + s() * 1.6), e: .7 + s() * .3, k: .28 + s() * .42 + (i % 11 === 0 ? 1.1 : 0) }));
  }

  /** The harbour. Every course is a straight line in film time, so scrubbing backwards sails them backwards. */
  placeBoats(add) {
    // kind, x and z at 210 s, heading in degrees (0 = away from the first shore, 90 = right), speed, size, wake
    const L = [[0, 30, -80, 97, 1.15, 1, 1.5], [0, 108, -172, -84, .8, 1.15, 1.2], [1, -15, -74, 160, .95, 1, 1], [1, 21, -66, -28, .9, 1, 1], [1, -52, -104, 118, .8, 1, .9], [3, 15, -56, -102, 2.5, 1, .8], [3, -38, -76, 80, 2.2, 1, .8], [2, -13, -47, -62, .34, 1.1, .3], [2, 17, -43, 48, .30, 1.15, .3], [2, -29, -60, 74, .36, 1.1, .3], [2, -25, -67, 66, .34, 1, 0], [2, -43, -70, 88, .30, 1.1, 0], [2, 40, -58, -70, .32, 1.1, 0], [2, 47, -98, 60, .3, 1, 0], [2, -58, -88, 40, .3, 1.1, 0], [3, 52, -72, -80, 1.7, 1, 0]];
    PIERS.forEach(([x, z], i) => { L.push([1, x + 1.25, z - 3, 180, 0, .9, 0], [3, x - .85, z - 1.2, 0, 0, 1, 0], [2, x - .85, z - 3.4, 0, 0, 1, 0], [i & 1 ? 2 : 3, x - .85, z - 5.6, 0, 0, 1, 0], [3, x + .85, z - 6.6, 180, 0, .9, 0]); });
    this.boatL = L; this.boats = [0, 1, 2, 3].map(k => { const l = L.filter(b => b[0] === k), g = boatGeometry(k), a = ['aA', 'aB', 'aC'].map(n => { const t = new THREE.InstancedBufferAttribute(new Float32Array(l.length * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, t); return t; }); g.instanceCount = l.length; return { l, a, o: add(g, SH.boatVS, SH.boatFS, { side: THREE.DoubleSide }) }; });
  }

  moveBoats(ft, t) {
    let w = 0; const W = this.U.uBoat.value;
    for (const { l, a } of this.boats) { l.forEach(([k, x0, z0, deg, v, s, wake], i) => {
      const h = deg * Math.PI / 180, dx = Math.sin(h), dz = -Math.cos(h), d = (ft - 210) * v, x = x0 + dx * d, z = z0 + dz * d, q = x0 * 1.7 + z0, big = k === 0 ? .12 : k === 1 ? .4 : 1;
      const roll = (Math.sin(t * 1.1 + q) * .045 + (k === 2 && v ? .20 : 0)) * big, pitch = Math.sin(t * 1.4 + q * 2) * .035 * big - (k === 3 && v ? .07 : 0), y = Math.sin(t * .9 + q * 1.3) * .025 * big;
      const f = v3(dx * Math.cos(pitch), -Math.sin(pitch), dz * Math.cos(pitch)), r = v3(-dz, 0, dx), u = v3().crossVectors(f, r).negate(); if (u.y < 0) u.negate(); const R = r.clone().multiplyScalar(Math.cos(roll)).addScaledVector(u, -Math.sin(roll)), Uu = u.clone().multiplyScalar(Math.cos(roll)).addScaledVector(r, Math.sin(roll));
      a[0].setXYZW(i, R.x * s, Uu.x * s, f.x * s, x); a[1].setXYZW(i, R.y * s, Uu.y * s, f.y * s, y); a[2].setXYZW(i, R.z * s, Uu.z * s, f.z * s, z); if (wake && w < 10) { const stern = k === 0 ? 6.2 : k === 1 ? 1.6 : .5; W[w++].set(x - dx * stern, z - dz * stern, dx * wake, dz * wake); }
    }); a.forEach(q => (q.needsUpdate = true)); }
    for (; w < 10; w++) W[w].set(0, 0, 0, 0);
  }

  moveShips(t) {
    const p = v3(), f = v3(), rr = v3(), u = v3(), n = v3();
    this.shipP.forEach((s, i) => {
      const at = (o, q) => { const a = s.p + (q * s.v) / s.R; return o.set(CITY.x + Math.cos(a) * s.R * 1.2, s.y + Math.sin(a * 2 + s.p) * 3, CITY.z + Math.sin(a) * s.R * s.e); };
      at(p, t); at(n, t + .25); f.subVectors(n, p).normalize(); rr.crossVectors(v3(0, 1, 0), f).normalize(); u.crossVectors(f, rr); const bank = .30 * Math.sign(s.v); const R = rr.clone().multiplyScalar(Math.cos(bank)).addScaledVector(u, Math.sin(bank)), Uu = u.clone().multiplyScalar(Math.cos(bank)).addScaledVector(rr, -Math.sin(bank));
      const k = s.k; [['x', 0], ['y', 1], ['z', 2]].forEach(([c, j]) => this.shipA[j].setXYZW(i, R[c] * k, Uu[c] * k, f[c] * k, p[c]));
    }); this.shipA.forEach(a => (a.needsUpdate = true));
  }

  update(S, t, frame, h) {
    const U = this.U, cam = this.camera; U.uT.value = t; U.uFrame.value = frame; updateCameraUniforms(this.cu, cam, h);
    // sun path
    const el = S.sunEl * Math.PI / 180, az = S.sunAz * Math.PI / 180; const sun = U.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    const alt = .05 + Math.max(cam.position.y, 0) * .01; U.uAlt.value = alt; const T = sunTransmittance(alt, sun.y); U.uSunCol.value.set(T[0], T[1], T[2]).multiplyScalar(18);
    const day = THREE.MathUtils.smoothstep(el, -.045, .03); const moon = this.tmp.set(-.52, .50, -.55).normalize(); const night = 1 - THREE.MathUtils.smoothstep(el, -.22, .06); U.uNight.value = night;
    U.uKeyDir.value.copy(day > .02 ? sun : moon); if (day > .02) U.uKeyCol.value.set(T[0], T[1], T[2]).multiplyScalar(4.6); else U.uKeyCol.value.set(.030, .040, .062).multiplyScalar(S.moon * (1 - day * 50));
    U.uStarI.value = S.stars * .30 * night; this.starPts.forEach((p, i) => { p.visible = night > .02; p.u.uPxH.value = i ? h * .5 : h; }); U.uRingI.value = S.ringLight;
    const map = { uFire: 'fire', uGlow: 'cityGlow', uGrow: 'grow', uLumen: 'lumen', uHouse: 'house', uCity: 'city', uWin: 'windows', uTraffic: 'traffic', uElev: 'elevator', uLaunch: 'launch', uCrowd: 'crowd', uLook: 'look', uWave: 'wave', uCloud: 'cloud', uCovr: 'cover', uFogH: 'fogH', uHaze: 'haze' }; for (const k in map) U[k].value = S[map[k]]; U.uFogD.value = S.fog;
    const fc = U.uFogCol.value, m = .16 + .75 * day; fc.set(.30 * T[0] * 3 + .05, .32 * T[1] * 3 + .06, .36 * T[2] * 3 + .08).multiplyScalar(m * .55); // only seen in reflections

    // ground mesh follows the view frustum
    const f = cam.getWorldDirection(U.uFwd.value); U.uYaw.value = Math.atan2(f.x, f.z); const pitch = Math.abs(f.y); U.uGridC.value.copy(cam.position);
    const hf = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect); U.uSpread.value = Math.min(6.2832, (hf * 2 + .45) * (1 + pitch * 2.2)); U.uBack.value = .4 + cam.position.y * (.5 + pitch * 1.2) * .5;
    this.grass.a.visible = S.grow > .02 && cam.position.y < 9 && cam.position.z > -6; const veg = S.grow > .01; this.treesNear.forEach(o => o.show(veg)); this.treesFar.forEach(o => o.show(veg)); this.towers.forEach(o => o.show(S.city > .005)); this.ships.show(S.traffic > .02); this.bridge.show(S.city > .3); const afloat = S.filmT > 203.7; U.uSail.value = afloat ? 1 : 0; this.boats.forEach(b => b.o.show(afloat)); if (afloat) this.moveBoats(S.filmT, t); if (S.traffic > .02) this.moveShips(t);
    this.beings.show(S.crowd >= 0 && S.beings > .5); this.fire.show(S.fire > .01); this.beam.show(S.elevator + S.launch > .005);
    this.reflect = cam.position.y < 70;
  }

  render(r, target, reflRT, volRT, comp, compPass) {
    const U = this.U; r.setClearColor(0, 1);
    this.pSky.render(r, this.sky); this.pAmb.render(r, this.amb); this.pOcean.render(r, this.ocean);
    if (this.lastKey.distanceToSquared(U.uKeyDir.value) > 1e-8) { this.pShadow.render(r, this.shadow); this.lastKey.copy(U.uKeyDir.value); }
    if (this.reflect) {
      const c = this.camera, m = this.mirror; m.fov = c.fov; m.aspect = c.aspect; m.updateProjectionMatrix(); const f = c.getWorldDirection(v3()), up = v3(0, 1, 0).applyQuaternion(c.quaternion);
      m.position.set(c.position.x, -c.position.y, c.position.z); m.up.set(up.x, -up.y, up.z); m.lookAt(m.position.x + f.x, m.position.y - f.y, m.position.z + f.z); updateCameraUniforms(this.mu, m, reflRT.height); U.uReflVP.value.copy(this.mu.uVP.value); U.tRefl.value = reflRT.texture;
      r.setRenderTarget(reflRT); r.clear(); r.render(this.reflScene, m);
    }
    r.setRenderTarget(target); r.clear(); r.render(this.scene, this.camera);
    this.volMat.u.tDepth.value = target.depthTexture; this.volMat.render(r, volRT);
    compPass.u.tA.value = target.texture; compPass.u.tVol.value = volRT.texture; compPass.u.tDepth.value = target.depthTexture; compPass.render(r, comp);
  }
  /** Embers, fireflies and traffic already carry their own circle of confusion, so they go on after the lens blur. */
  renderPoints(r, target) { this.overlay.add(this.particles.points); r.autoClear = false; r.setRenderTarget(target); r.render(this.overlay, this.camera); r.autoClear = true; }
}
