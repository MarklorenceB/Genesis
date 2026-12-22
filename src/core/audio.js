// The score is one note. Every voice is a whole-number relative of the particle's 55 Hz hum:
// partials are added as the universe gains structure and removed again until a single sine is left.
const F0 = 55;
const R = [1, 3 / 2, 2, 9 / 4, 5 / 2, 3, 10 / 3, 15 / 4, 4, 9 / 2, 5, 6, 15 / 2, 8];
//                 1   3/2  2   9/4  5/2  3  10/3 15/4  4   9/2  5   6  15/2  8
const CHORDS = [
  [0,   [.5, 0,  .5, 0,   0,  .15, 0,   0,  .1,  0,   0,  0,   0,  0]],
  [13.9,[.5, 0,  .7, 0,   0,  .4,  0,   0,  .4,  0,   0,  .2,  0,  .2]],
  [14,  [1,  1,  .8, .5,  0,  .8,  0,   .3, .6,  .5,  0,  .4,  .2, .3]],
  [27,  [.8, .6, .7, 0,   .5, .6,  0,   .4, .4,  0,   .3, .3,  .2, .1]],
  [44,  [.7, 0,  .7, .4,  0,  .7,  .5,  0,  .4,  .4,  0,  .3,  0,  .2]],
  [64,  [.8, .6, .7, 0,   .7, .7,  0,   .5, .4,  .3,  .4, .3,  .3, .1]],
  [88,  [.9, 0,  .6, .3,  0,  .3,  .5,  0,  .3,  0,   .1, 0,   0,  0]],
  [97,  [1,  .9, .9, .3,  .8, .9,  0,   .6, .7,  .4,  .6, .5,  .4, .4]],
  [118, [.9, .3, .7, .5,  0,  .5,  .4,  0,  .3,  .3,  0,  .1,  0,  0]],
  [134, [.6, .6, .7, 0,   .6, .7,  .3,  0,  .5,  0,   .4, .4,  0,  .2]],
  [160, [.5, .7, .6, .5,  0,  .8,  0,   .5, .4,  .6,  0,  .4,  .4, .2]],
  [174, [.6, .7, .7, 0,   .8, .8,  0,   .6, .6,  .4,  .6, .5,  .4, .3]],
  [188, [.7, 0,  .5, 0,   .3, .5,  .4,  0,  .3,  0,   .3, .1,  0,  0]],
  [204, [.8, .7, .7, .5,  0,  .7,  0,   .5, .5,  .5,  .2, .4,  .4, .2]],
  [220, [1,  .9, .9, 0,   .9, .9,  .2,  .7, .8,  .4,  .8, .6,  .5, .5]],
  [240, [.9, .5, .8, .5,  .2, .7,  .5,  .2, .5,  .5,  0,  .4,  0,  .3]],
  [252, [1,  0,  .5, 0,   0,  .2,  .3,  0,  .1,  0,   0,  0,   0,  0]],
  [264, [1,  0,  .9, 0,   0,  .5,  0,   0,  .5,  0,   0,  .3,  0,  .3]],
  [270, [.6, 0,  .3, 0,   0,  0,   0,   0,  0,   0,   0,  0,   0,  0]],
  [272, [.5, 0,  .5, 0,   0,  .15, 0,   0,  .1,  0,   0,  0,   0,  0]],
];
function chordAt(t) { let i = 0; while (i < CHORDS.length - 2 && t >= CHORDS[i + 1][0]) i++; const [a, A] = CHORDS[i], [b, B] = CHORDS[i + 1]; const k = Math.min(1, Math.max(0, (t - a) / Math.min(6, b - a))); const P = i ? CHORDS[i - 1][1] : A; return A.map((v, j) => P[j] + (v - P[j]) * k * k * (3 - 2 * k)); }

export class Score {
  constructor(ctx, seed = 1) {
    this.ctx = ctx; this.s = seed; this.last = -1; this.nextBell = 0; this.nextPulse = 0; this.pulseI = 0; this.nextCrack = 0; const g = this.gain.bind(this);
    this.out = g(0); const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3.2; comp.attack.value = .012; comp.release.value = .35; comp.knee.value = 14;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .12; lim.knee.value = 0;
    this.bus = g(.80); this.bus.connect(comp).connect(lim).connect(this.out).connect(ctx.destination);
    this.verb = ctx.createConvolver(); this.verb.buffer = this.impulse(6.5); this.wet = g(.62); this.verb.connect(this.wet).connect(this.bus);
    this.padLP = ctx.createBiquadFilter(); this.padLP.type = 'lowpass'; this.padLP.Q.value = .4; this.pad = g(0); this.padLP.connect(this.pad); this.pad.connect(this.bus); const ps = g(.75); this.pad.connect(ps).connect(this.verb);
    this.voices = R.map((r, i) => {
      const v = g(0), pan = ctx.createStereoPanner(); pan.pan.value = (i % 2 ? 1 : -1) * Math.min(.75, i * .07); const f = F0 * r;
      for (const [d, type, a] of [[-3.2, 'sawtooth', .13], [3.4, 'sawtooth', .13], [0, 'sine', .62], [1.6, 'triangle', .22]]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = d + (this.r() - .5) * 2; const og = g(a); o.connect(og).connect(v); o.start(); }
      const lfo = ctx.createOscillator(), lg = g(.32); lfo.frequency.value = .035 + this.r() * .09; const sw = g(.68); lfo.connect(lg).connect(sw.gain); lfo.start(); v.connect(sw).connect(pan).connect(this.padLP); return v;
    });
    this.sub = this.osc('sine', F0 / 2, 0); this.sub2 = this.osc('sine', F0, 0); this.hum = this.osc('sine', F0 * 4, 0, true);
    const N = this.noise = this.noiseBuffer(9); const src = (type, f, q, to) => { const s = ctx.createBufferSource(); s.buffer = N; s.loop = true; s.start(0, this.r() * 8); const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const a = g(0); s.connect(b).connect(a); to.forEach(x => a.connect(x)); return { f: b.frequency, g: a.gain }; };
    this.wind = src('bandpass', 420, .8, [this.bus, this.verb]); this.wind2 = src('bandpass', 1300, 3.5, [this.verb]); this.sea = src('lowpass', 520, .3, [this.bus]); this.hiss = src('highpass', 3200, .3, [this.bus]); this.rum = src('lowpass', 62, .9, [this.bus]); this.fire = src('bandpass', 260, .7, [this.bus]);
  }
  r() { this.s = (this.s * 48271) % 2147483647; return this.s / 2147483647; }
  gain(v) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  osc(type, f, a, wet) { const o = this.ctx.createOscillator(), g = this.gain(a); o.type = type; o.frequency.value = f; o.connect(g).connect(this.bus); if (wet) g.connect(this.verb); o.start(); return { f: o.frequency, g: g.gain }; }
  noiseBuffer(sec) { const c = this.ctx, b = c.createBuffer(2, c.sampleRate * sec, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let a = 0, e = 0, f = 0; for (let i = 0; i < d.length; i++) { const w = this.r() * 2 - 1; a = .997 * a + w * .03; e = .96 * e + w * .11; f = .6 * f + w * .3; d[i] = (a * 1.6 + e * .8 + f * .45) * .8; } const n = 4000; for (let i = 0; i < n; i++) { const x = i / n; d[i] = d[i] * x + d[d.length - n + i] * (1 - x); } } return b; }
  impulse(sec) { const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; const cut = .62 * Math.pow(1 - t, 2.2) + .025; lp += cut * ((this.r() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - t, 2.6) * Math.min(1, i / (c.sampleRate * .018)) * .42; } } return b; }

  bell(at, f, a, len = 4.5, pan = 0) { const c = this.ctx, o = c.createOscillator(), m = c.createOscillator(), mg = this.gain(f * 1.4), g = this.gain(0), p = c.createStereoPanner(); p.pan.value = pan; m.frequency.value = f * 3.0; o.frequency.value = f; mg.gain.setValueAtTime(f * 1.1, at); mg.gain.exponentialRampToValueAtTime(f * .01, at + len * .35); m.connect(mg).connect(o.frequency); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(a, at + .006); g.gain.exponentialRampToValueAtTime(1e-4, at + len); o.connect(g).connect(p); const d = this.gain(.45); p.connect(d).connect(this.bus); p.connect(this.verb); o.start(at); m.start(at); o.stop(at + len + .1); m.stop(at + len + .1); }
  boom(at, f0, f1, len, a) { const c = this.ctx, o = c.createOscillator(), g = this.gain(0); o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len * .5); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(a, at + .012); g.gain.exponentialRampToValueAtTime(1e-4, at + len); o.connect(g).connect(this.bus); const w = this.gain(.35); g.connect(w).connect(this.verb); o.start(at); o.stop(at + len + .1); }
  burst(at, len, f0, f1, a, attack = .01) { const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = this.gain(0); s.buffer = this.noise; s.loop = true; b.type = 'lowpass'; b.Q.value = .6; b.frequency.setValueAtTime(f0, at); b.frequency.exponentialRampToValueAtTime(f1, at + len); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(a, at + attack); g.gain.exponentialRampToValueAtTime(1e-4, at + len); s.connect(b).connect(g); g.connect(this.bus); g.connect(this.verb); s.start(at, this.r() * 5); s.stop(at + len + .1); }

  /** Pull every voice toward the film's current state. t is film time, now is audio time. */
  update(S, t, now, vol = 1) {
    const to = (p, v, k = .18) => p.setTargetAtTime(v, now, k); to(this.out.gain, vol, .12); const C = chordAt(t);
    this.voices.forEach((v, i) => to(v.gain, C[i] * .105 / (1 + i * .085), .5)); to(this.pad.gain, S.aPad * .54, .25); to(this.padLP.frequency, 180 + 3600 * S.aBright * S.aBright + 420 * S.aBright, .3);
    to(this.sub.g, S.aSub * .22); to(this.sub2.g, S.aSub * .09); to(this.hum.g, .034 * S.core * (t < 14 || t > 270 ? 1 : 0)); to(this.hum.f, F0 * 4 * (t > 11 && t < 14 ? Math.pow(2, (t - 11) * .66) : 1), .05);
    const sw = .5 + .5 * Math.sin(now * .21) * Math.sin(now * .083 + 1), wv = Math.pow(.5 + .5 * Math.sin(now * .62 + Math.sin(now * .17)), 2);
    to(this.wind.g, S.aWind * (.10 + .20 * sw), .4); to(this.wind.f, 260 + 520 * sw, .5); to(this.wind2.g, S.aWind * .055 * sw, .5); to(this.wind2.f, 900 + 700 * sw, .6);
    to(this.sea.g, S.aSea * (.16 + .34 * wv), .3); to(this.sea.f, 320 + 700 * wv, .3); to(this.hiss.g, S.aSea * (.02 + .10 * wv * wv) + S.aFire * .012, .3); to(this.rum.g, S.aRumble * .52); to(this.fire.g, S.aFire * .10);
    const on = C.map((c, i) => (c > .28 ? i : -1)).filter(i => i > 1);
    if (now >= this.nextBell && S.aBells > .02 && on.length) { const i = on[(this.r() * on.length) | 0], o = this.r() > .45 ? 4 : 2; this.bell(now + .03, F0 * R[i] * o, .030 + .035 * this.r(), 3.5 + this.r() * 4, this.r() * 1.5 - .75); this.nextBell = now + (.35 + this.r() * 2.6) / (.25 + S.aBells); }
    if (S.aPulse > .02 && on.length) { if (now >= this.nextPulse) { const pat = [0, 2, 4, 1, 3, 5, 2, 4], i = on[pat[this.pulseI % 8] % on.length]; this.bell(now + .02, F0 * R[i] * (this.pulseI % 4 === 0 ? 1 : 2), .040 * S.aPulse * (this.pulseI % 4 === 0 ? 1.5 : 1), 1.1, Math.sin(this.pulseI) * .5); if (this.pulseI % 8 === 0) this.boom(now + .02, 70, 48, .5, .16 * S.aPulse); this.pulseI++; this.nextPulse = Math.max(this.nextPulse + .3333, now + .1); } } else this.nextPulse = now;
    if (S.aFire > .1 && now >= this.nextCrack) { this.burst(now + .02, .02 + this.r() * .05, 5200, 1400, S.aFire * (.05 + .22 * this.r() * this.r()), .001); this.nextCrack = now + .03 + this.r() * this.r() * .5; }
    if (t < 13.4 && Math.floor(t / 1.9) !== Math.floor(this.last / 1.9) && t > 1) { this.boom(now + .02, 62, 41, .42, .30); this.boom(now + .30, 55, 38, .36, .19); } // a heartbeat
    const hit = x => this.last >= 0 && this.last < x && t >= x && t - this.last < .8;
    if (hit(12.2)) this.burst(now, 1.9, 300, 9000, .32, 1.75);
    if (hit(14)) { this.boom(now, 150, 24, 7.5, 1.0); this.boom(now, 58, 30, 4, .6); this.burst(now, 8.5, 12000, 70, .95, .004); for (let i = 0; i < 9; i++) this.bell(now + .05 + i * .07, F0 * R[2 + i] * 2, .055, 8, (i / 8) * 1.6 - .8); }
    if (hit(28)) [4, 7, 8, 11].forEach((i, k) => this.bell(now + k * .16, F0 * R[i] * 2, .06, 7, k * .4 - .6));
    if (hit(96)) { this.boom(now, 120, 30, 5.5, .8); this.burst(now, 5, 8000, 120, .55, .01); [2, 4, 5, 7, 8].forEach((i, k) => this.bell(now + k * .05, F0 * R[i] * 4, .045, 7, k * .3 - .6)); }
    for (const x of [117.3, 119.1, 120.2, 122.4, 124.1]) if (hit(x)) { this.boom(now, 90, 26, 2.8, .45); this.burst(now, 1.8, 1600, 80, .28); }
    if (hit(143.4)) this.burst(now, 5.5, 500, 3800, .5, 3); if (hit(223.6)) this.burst(now, 6, 260, 5200, .5, 4.4);
    if (hit(184)) this.burst(now, .8, 900, 3600, .18, .35);
    if (hit(249)) this.burst(now, 2.1, 200, 7000, .42, 2.0); if (hit(251.05)) { this.boom(now, 100, 20, 8.5, 1.05); this.burst(now, 4.5, 5000, 60, .55, .005); }
    this.last = t;
  }
}
