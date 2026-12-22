import './style.css';
import * as THREE from 'three';
import { rt } from './core/pass.js';
import { bake } from './core/bake.js';
import { Post } from './core/post.js';
import { pickTier, Governor } from './core/quality.js';
import { buildTimeline, paths, particleState, LINES, LENGTH, wrap } from './core/timeline.js';
import { Clock } from './core/input.js';
import { Score } from './core/audio.js';
import { Particles } from './space/particles.js';
import { Space } from './space/space.js';
import { Surface } from './surface/surface.js';

const $ = s => document.querySelector(s); const params = new URLSearchParams(location.search);
const canvas = $('#film'), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; if (matchMedia('(pointer: fine)').matches) document.documentElement.classList.add('fine');

const reveal = () => { document.documentElement.classList.remove('boot'); $('#load').textContent = ''; };
function fail(m) { reveal(); document.body.insertAdjacentHTML('beforeend', `<div id="fail">${m}</div>`); }
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }); } catch { fail('Genesis needs WebGL 2. Open it in a current version of Chrome, Safari, Edge or Firefox, with hardware acceleration turned on.'); throw new Error('no webgl2'); }
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true; renderer.info.autoReset = false;
const gl = renderer.getContext(); gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_float_blend');
if (!params.has('debug')) renderer.debug.checkShaderErrors = false;

const q = pickTier(gl), gov = new Governor(q); const film = { S: null, tl: null }; Object.assign(film, buildTimeline()); const S = film.S;
const baked = bake(renderer, q); const particles = new Particles(q.particles, baked.noise3, baked.curl3); const space = new Space(baked, q, particles), surface = new Surface(renderer, baked, q, particles); const post = new Post(), clock = new Clock();

let W = 0, H = 0, scale = 0;
function resize(force) {
  const dpr = Math.min(devicePixelRatio || 1, 2), cw = innerWidth, ch = innerHeight; const w = Math.round(cw * dpr), h = Math.round(ch * dpr);
  if (w !== W || h !== H) { W = w; H = h; renderer.setPixelRatio(1); renderer.setSize(w, h, false); force = true; }
  if (force || scale !== gov.scale) { scale = gov.scale; const k = Math.min(scale, dpr); post.resize(Math.round(cw * k), Math.round(ch * k), q.samples); for (const c of [space.camera, surface.camera]) { c.aspect = cw / ch; c.updateProjectionMatrix(); } }
}
addEventListener('resize', () => resize());

// ---- camera
const K = new Float32Array(8), P = new THREE.Vector3(), Q = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function aim(cam, path, t, time, ground) {
  path(t, K); P.set(K[0], K[1], K[2]); Q.set(K[3], K[4], K[5]); if (ground) { const g = ground(P.x, P.z) + .16; if (P.y < g + .4) { const d = P.y - g; P.y = g + .4 * Math.exp((d - .4) / .4); } }
  const portrait = Math.max(1, 1.25 / cam.aspect); Z.subVectors(P, Q); const dist = Z.length(); Z.normalize(); X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X);
  const m = reduced ? 0 : 1, p = clock.pointer, sh = S.shake * m, L = Math.min(dist, 12); const n = (f, o) => Math.sin(time * f + o) * .6 + Math.sin(time * f * 2.17 + o * 1.7) * .4;
  const par = t > 185 && t < 194 ? .012 : .035; P.addScaledVector(X, (p.sx * par + n(.31, 0) * .004 + n(7.3, 1) * .006 * sh) * L).addScaledVector(Y, (p.sy * par * .6 + n(.27, 3) * .004 + n(8.1, 2) * .006 * sh) * L);
  if (ground) P.y = Math.max(P.y, ground(P.x, P.z) + .10, .12);
  cam.position.copy(P); cam.up.copy(UP); cam.lookAt(Q); cam.rotateZ((K[7] * m + n(5.3, 4) * .10 * sh) * Math.PI / 180); const f = 2 * Math.atan(Math.tan(K[6] * Math.PI / 360) * (1 + (portrait - 1) * .75)) * 180 / Math.PI; if (Math.abs(cam.fov - f) > 1e-3) { cam.fov = Math.min(f, 110); } cam.updateProjectionMatrix(); return dist;
}

const ACTS = [14, 32, 52, 78, 102, 144.3, 147.3, 166, 186, 199, 213, 227, 229.6, 243, 251, LENGTH]; const actOf = t => ACTS.findIndex(a => t < a);
const ray = new THREE.Vector3(); let frame = 0, realT = 0; const white = new THREE.Vector2();

function draw(t, dt) {
  frame++; realT += dt; const time = realT; film.tl.time(t, true); S.filmT = t; particleState(t, S); if (reduced) { S.flash *= .15; S.warp = 0; S.shake = 0; }
  gov.enter(actOf(t)); resize(); const inSurface = t >= 146 && t < 228; const kx = S.cross; const drawSpace = kx < .999, drawSurf = kx > .001; const u = particles.simP.u;
  let dist = 5; if (drawSpace) { const d = aim(space.camera, t < 200 ? paths.a : paths.b, t, time, null); space.update(S, time, frame, post.h); if (!inSurface) dist = d; }
  if (drawSurf) { const d = aim(surface.camera, paths.surface, t, time, baked.heightAt); surface.update(S, time, frame, post.h); if (inSurface) dist = d; }
  const cam = inSurface ? surface.camera : space.camera;
  // particles
  u.uTextA.value = 13 * Math.min(1, .42 + .46 * cam.aspect); u.uT.value = time; u.uA.value = S.pA; u.uB.value = S.pB; u.uMix.value = S.pMix; u.uBang.value = S.bang; u.uWeb.value = S.web; u.uFall.value = S.fall; u.uSwarm.value = S.swarm; u.uTraffic.value = S.traffic; u.uCount.value = S.count; u.uFireAmt.value = S.fire; u.uSpore.value = S.spore; u.uLaunch.value = S.launch; u.uMolten.value = Math.min(1, S.molten * 1.5); u.uDim.value = S.dim; u.uCam.value.copy(cam.position); cam.getWorldDirection(u.uFwd.value);
  const pt = clock.pointer, o = particles.offP.u; ray.set(pt.sx, pt.sy, .5).unproject(cam).sub(cam.position).normalize(); o.uRo.value.copy(cam.position); o.uRd.value.copy(ray); o.uRad.value = S.touch; const sp = Math.min(1, Math.hypot(pt.vx, pt.vy) * .55); o.uForce.value = pt.d * 7.5 - sp * 5.0 * (1 - pt.d); o.uSpin.value = pt.d * 6.5 + sp * 1.5; const gk = inSurface ? 0 : Math.max(0, Math.min(1, (t - 53) / 4, (100 - t) / 4)), frac = 1 - .3 * gk; particles.step(renderer, dt, inSurface, frac); // the galaxy overdraws heavily, so a third of it is implied
  const m = particles.mat.uniforms; m.uH.value = post.h; m.uFocus.value = dist * S.focusK; m.uAper.value = S.aper; m.uGain.value = particles.gainN / (inSurface ? 1 : frac); m.uMaxS.value = Math.min(64, post.h * .05); m.uNear.value = inSurface ? .12 : .10; m.uDepthOn.value = inSurface ? 1 : 0; m.tDepth.value = inSurface ? post.main.depthTexture : null; m.uRes.value.set(post.w, post.h);
  // worlds
  particles.points.visible = true; let A = null, B = null;
  if (drawSpace) { particles.points.visible = !inSurface; space.render(renderer, post.main, post.vol); A = post.main.texture; if (drawSurf) { copy(post.main.texture, post.dofOut); A = post.dofOut.texture; } }
  if (drawSurf) { particles.points.visible = inSurface; surface.render(renderer, post.main, post.refl, post.vol, post.compRT, post.comp); B = post.compRT.texture;
    if (S.aper > .0005 && !drawSpace && post.h > 300) { const d = post.dof.u; d.tA.value = B; d.tDepth.value = post.main.depthTexture; d.uTx.value.set(1 / post.w, 1 / post.h); d.uNear.value = surface.camera.near; d.uFar.value = surface.camera.far; d.uFocus.value = dist; d.uAper.value = S.aper * 55; d.uMax.value = post.h * .016; d.uFrame.value = 0; post.dof.render(renderer, post.dofRT); post.dofMix.u.tA.value = B; post.dofMix.u.tB.value = post.dofRT.texture; post.dofMix.render(renderer, post.dofOut); B = post.dofOut.texture; surface.renderPoints(renderer, post.dofOut); } else surface.renderPoints(renderer, post.compRT); }
  const x = post.mix.u; x.tA.value = A || B; x.tB.value = B || A; x.uK.value = !A ? 1 : !B ? 0 : kx; x.uEA.value = S.expA; x.uEB.value = S.expB; post.mix.render(renderer, post.mixRT);
  post.run(renderer, post.mixRT.texture, S, frame, W, H);
}
function copy(tex, target) { const x = post.mix.u; x.tA.value = tex; x.tB.value = tex; x.uK.value = 0; x.uEA.value = 1; x.uEB.value = 1; post.mix.render(renderer, target); }

// ---- words
const line = $('#line'); let li = -1;
function words(t) { let i = LINES.findIndex(l => t >= l[0] && t < l[1]); if (i !== li) { li = i; if (i >= 0) line.textContent = LINES[i][2]; } if (i >= 0) { const [a, b] = LINES[i]; const s = x => x * x * (3 - 2 * x), k = s(Math.min(1, Math.max(0, (t - a) / 1.1))) * s(Math.min(1, Math.max(0, (b - t) / 1.1))); line.style.opacity = k * .92; line.style.filter = k < .98 ? `blur(${((1 - k) * 5).toFixed(2)}px)` : 'none'; } else line.style.opacity = 0; }

// ---- sound, controls
let score = null, ctx = null, muted = false;
clock.on('gesture', () => { if (!ctx) { try { ctx = new AudioContext({ latencyHint: 'playback' }); score = new Score(ctx, 1 + (Math.random() * 1e6 | 0)); } catch { /* the film still plays silently */ } } if (ctx?.state === 'suspended' && !document.hidden) ctx.resume(); $('#begin').classList.add('gone'); label(); });
const label = () => { $('#sound').textContent = !ctx ? 'Click for sound' : muted ? 'Sound off' : 'Sound on'; $('#sound').setAttribute('aria-pressed', String(!muted)); $('#mode').textContent = !clock.playing ? 'Paused. Press space to play' : clock.auto ? 'Playing. Scroll to move through time' : 'Scroll moves time. Click to let it play'; };
const mute = () => { const first = !ctx; clock.fire('gesture'); if (first) return; muted = !muted; label(); }; clock.on('mute', mute); $('#sound').onclick = mute; $('#mode').onclick = () => { if (!clock.playing) { clock.playing = true; label(); } else clock.setAuto(!clock.auto); }; clock.on('mode', label);
clock.on('full', () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); });
// The film starts itself as soon as it is ready. Browsers only allow sound after a click, so it says so.
const alone = () => { if (clock.started || reduced) return; clock.begin(false); const b = $('#begin'); b.classList.remove('gone', 'on'); b.classList.add('sound'); b.textContent = 'Click for sound'; setTimeout(() => ctx || b.classList.add('on'), 700); setTimeout(() => b.classList.add('gone'), 16000); };
clock.on('begin', () => $('#begin').classList.add('gone')); $('#begin').onclick = () => clock.begin(true); if (reduced) clock.auto = false; label();
const orbit = $('#orbit'), arc = orbit.querySelector('.p'), hands = $('#hands'); let idle; clock.on('move', e => { orbit.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; orbit.classList.toggle('on', !e.target.closest?.('button')); if (clock.started) hands.classList.add('on'); clearTimeout(idle); idle = setTimeout(() => { orbit.classList.remove('on'); hands.classList.remove('on'); }, 2400); });
document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

// ---- boot: compile everything while the particle is still alone
clock.attach(canvas); let lastT = performance.now(), ready = false; const manual = params.has('manual');
function loop(now) { requestAnimationFrame(loop); const dt = Math.min(.1, (now - lastT) / 1000); lastT = now; gov.tick(dt); const t = clock.tick(dt); draw(t, dt); words(t); arc.setAttribute('stroke-dasharray', `${(t / LENGTH * 100).toFixed(2)} 100`); if (score && ctx.state === 'running') score.update(S, t, ctx.currentTime, muted ? 0 : clock.playing ? 1 : .35); }
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });

async function warm() { resize(true); // touch every act once, tiny, so no shader compiles mid-film
  if (params.has('nowarm')) return; const f = gov.fixed; gov.fixed = '.12'; let n = 0; const acts = [5, 15, 26, 45, 70, 90, 97, 108, 120, 135, 145.6, 155, 172, 186, 206, 216, 221, 228.4, 236, 246, 252, 260]; for (const t of acts) { draw(t, .016); gl.flush(); $('#load').textContent = `Loading ${Math.round(++n / acts.length * 100)}%`; await new Promise(r => setTimeout(r)); } gov.fixed = f; resize(true); }
warm().then(() => { ready = true; const t0 = params.get('t'); if (t0) { clock.t = +t0; clock.started = true; $('#begin').classList.add('gone'); } for (let i = 0; i < 4; i++) draw(clock.t, .016); reveal(); window.__genesis.ready = true; if (manual) return; lastT = performance.now(); requestAnimationFrame(loop); if (!t0) { if (reduced) setTimeout(() => clock.started || $('#begin').classList.add('on'), 1500); else alone(); } });

window.__genesis = { ready: false, S, clock, gov, q, renderer, gl, post, surface, space, particles, baked, Score, LENGTH,
  /** Deterministic still: settle for n frames at film time t. */
  still(t, n = 3, dt = .016) { for (let i = 0; i < n; i++) draw(wrap(t), dt); words(t); }, draw, setTime(v) { realT = v; } };
