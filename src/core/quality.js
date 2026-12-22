// Tier picks memory-bound settings once; the governor then trades resolution for frame rate continuously.
const TIERS = {
  ultra: { particles: 1024, noise3: 128, height: 2048, grid: [900, 560], nebula: 64, cloud: 34, fog: 28, grass: 110000, trees: [230, 7000], towers: 300, panels: 2600, samples: 4, max: 1.6, start: 1.25, stars: 11000 },
  high: { particles: 724, noise3: 128, height: 2048, grid: [720, 460], nebula: 50, cloud: 20, fog: 17, grass: 72000, trees: [170, 5200], towers: 260, panels: 1900, samples: 4, max: 1.35, start: 1.0, stars: 9000 },
  medium: { particles: 512, noise3: 96, height: 1536, grid: [520, 340], nebula: 38, cloud: 20, fog: 17, grass: 38000, trees: [110, 2800], towers: 190, panels: 1200, samples: 2, max: 1.1, start: .85, stars: 6500 },
  low: { particles: 360, noise3: 64, height: 1024, grid: [340, 240], nebula: 26, cloud: 14, fog: 12, grass: 14000, trees: [60, 1200], towers: 130, panels: 700, samples: 0, max: .85, start: .6, stars: 4000 },
};
export function pickTier(gl) {
  const q = new URLSearchParams(location.search).get('q'); if (TIERS[q]) return { name: q, ...TIERS[q] };
  const e = gl.getExtension('WEBGL_debug_renderer_info'), n = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; let t = 'medium';
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (/SwiftShader|llvmpipe|Software/i.test(n)) t = 'low'; else if (/Apple M\d+ (Pro|Max|Ultra)|RTX|RX [67]\d{3}/i.test(n)) t = 'ultra'; else if (/Apple/i.test(n) && !coarse) t = 'high'; else if (coarse) t = 'low';
  return { name: t, ...TIERS[t] };
}
// Relative starting resolution per act, from measured GPU cost, so the first viewing does not have to hunt.
const PRIOR = [1, .9, 1, .8, .8, 1, .7, 1, .8, .8, .8, 1, .7, 1, 1, 1];
/** Keeps frames inside budget. Learns a scale per act, so revisiting a heavy scene does not stutter twice. */
export class Governor {
  constructor(q) { this.q = q; this.steps = [.5, .6, .7, .8, .9, 1, 1.12, 1.25, 1.4, 1.6].filter(s => s <= q.max + .01); this.i = Math.max(0, this.steps.findLastIndex(s => s <= q.start)); this.acc = 0; this.n = 0; this.cool = 1.5; this.mem = {}; this.prior = PRIOR; this.good = 0; this.fixed = new URLSearchParams(location.search).get('scale'); }
  get scale() { return this.fixed ? +this.fixed : this.steps[this.i]; }
  enter(act) { if (act === this.act) return; this.act = act; const want = this.mem[act] ?? Math.max(0, this.steps.findLastIndex(s => s <= this.q.start * (PRIOR[act] ?? 1) + .001)); if (want !== this.i) { this.i = want; this.cool = .8; } this.acc = this.n = 0; }
  tick(dt) {
    if (this.fixed || document.hidden || dt > .25) return; this.cool -= dt; if (this.cool > 0) return; this.acc += dt; this.n++;
    if (this.acc < .75) return; const ms = this.acc / this.n * 1000; this.acc = this.n = 0; const i = this.i;
    if (ms > 19.5) { this.i = Math.max(0, i - (ms > 28 ? 2 : 1)); this.good = 0; (this.ceil ??= {})[this.act] = { i: this.i, t: performance.now() }; } else if (ms < 17.4 && ++this.good >= 4) { const c = this.ceil?.[this.act], cap = c && performance.now() - c.t < 90000 ? c.i : 99; this.i = Math.min(this.steps.length - 1, i + 1, cap); this.good = 0; }
    if (this.i !== i) { this.cool = 1.2; } this.mem[this.act] = this.i;
  }
}
