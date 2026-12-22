import { LENGTH, wrap } from './timeline.js';

/** The film clock. Autoplay runs at 1x; the wheel takes hold of time and lets it go again. */
export class Clock {
  constructor() { this.t = 0; this.v = 0; this.rate = 0; this.playing = true; this.auto = true; this.started = false; this.hold = 0; this.pointer = { x: 0, y: 0, sx: 0, sy: 0, vx: 0, vy: 0, down: 0, moved: 0, d: 0 }; this.handlers = {}; }
  on(k, f) { this.handlers[k] = f; }
  fire(k, ...a) { this.handlers[k]?.(...a); }
  attach(el) {
    const P = this.pointer; const nudge = d => { this.begin(false); this.v += d; this.hold = 1.1; };
    addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey) return; const px = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY; nudge(Math.max(-160, Math.min(160, px)) * .021); }, { passive: false });
    let ty = null, moved = 0; addEventListener('touchstart', e => { ty = e.touches[0].clientY; moved = 0; }, { passive: true });
    addEventListener('touchmove', e => { const y = e.touches[0].clientY; const d = ty - y; ty = y; moved += Math.abs(d); if (moved > 12) nudge(d * .055); e.preventDefault(); }, { passive: false });
    addEventListener('pointermove', e => { P.x = e.clientX / innerWidth * 2 - 1; P.y = -(e.clientY / innerHeight * 2 - 1); P.moved = performance.now(); this.fire('move', e); });
    el.addEventListener('pointerdown', () => { P.down = 1; this.begin(true); }); addEventListener('pointerup', () => (P.down = 0)); addEventListener('pointercancel', () => (P.down = 0));
    addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key; const onBtn = e.target.closest?.('button');
      if (k === ' ' && !onBtn) { e.preventDefault(); if (!this.started) this.begin(true); else { this.playing = !this.playing; this.fire('mode'); } } else if (k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); nudge(3.2); } else if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); nudge(-3.2); } else if (k === 'Home') { this.t = 0; } else if (k === 'm' || k === 'M') this.fire('mute'); else if (k === 'a' || k === 'A') this.setAuto(!this.auto); else if (k === 'f' || k === 'F') this.fire('full'); else if (k === 'Enter' && !onBtn) this.begin(true); else return; });
  }
  begin(gesture) { if (gesture) this.fire('gesture'); if (this.started) return; this.started = true; this.fire('begin'); }
  setAuto(v) { this.auto = v; this.playing = true; this.fire('mode'); }
  tick(dt) {
    const P = this.pointer; const k = 1 - Math.exp(-dt * 5), px = P.sx, py = P.sy; P.sx += (P.x - P.sx) * k; P.sy += (P.y - P.sy) * k; P.vx = (P.sx - px) / Math.max(dt, .001); P.vy = (P.sy - py) / Math.max(dt, .001); P.d += (P.down - P.d) * (1 - Math.exp(-dt * 6));
    this.hold -= dt; const target = this.started && this.playing && this.auto && this.hold <= 0 ? 1 : 0; this.rate += (target - this.rate) * (1 - Math.exp(-dt * (target ? 1.6 : 7)));
    this.v *= Math.exp(-dt * 3.6); if (Math.abs(this.v) < .002) this.v = 0; if (!this.started) { this.t = Math.min(this.t + dt, 2.4); return this.t; }
    this.t = wrap(this.t + (this.rate + this.v) * dt); return this.t;
  }
}
export { LENGTH };
