// The page's side of reviewer.js.
const at = p => new URL(p, import.meta.url).href;
export class Desk {
  constructor(ai) { this.ai = ai; this.jobs = new Map(); this.seq = 0; this.kept = new Map(); this.hold = false; }
  start() {
    if (this.w) return;
    const w = this.w = new Worker(new URL('./reviewer.js?v=fff3ce38', import.meta.url), { type: 'module' });
    w.onerror = e => { w.terminate(); this.w = null; const l = [...this.jobs.values()]; this.jobs.clear(); l.forEach(j => j.no(new Error(e.message || '検討を始められませんでした'))); };
    w.onmessage = ({ data: d }) => {
      if (d.ask) return this.ai.probs(...d.probs, 2).then(p => w.postMessage({ answer: d.ask, p }), e => w.postMessage({ answer: d.ask, error: e.message }));
      const j = this.jobs.get(d.id); if (!j) return;
      if (d.p != null) return j.tick(d.p); if (d.part) return j.part(...d.part);
      this.jobs.delete(d.id); if (d.error) j.no(new Error(d.error)); else j.ok(d.an ?? d.looked);
    };
    w.postMessage({ init: { rules: at('../mcr.wasm?v=4'), estimates: at('../estimates.bin?v=2') } });
    if (this.hold) w.postMessage({ hold: true });
  }
  send(m, tick, part) { this.start(); return new Promise((ok, no) => { const id = m.id ?? 'q' + ++this.seq; this.jobs.set(id, { ok, no, tick, part }); this.w.postMessage({ ...m, id }); }); }
  /** quiet: nobody waits for it. */
  review(rec, quiet, tick, part) { return this.send({ id: rec.id, rec, quiet }, tick, part); }
  /** Somebody is using the page: what nobody waits for pauses for a moment. */
  touch() { if (this.jobs.size) this.w?.postMessage({ rest: 1500 }); }
  hurry(id) { this.w?.postMessage({ hurry: id }); }
  setHold(v) { if (v === this.hold) return; this.hold = v; this.w?.postMessage({ hold: v }); }
  /** The waits of some hands at one moment (look() in reviewer.js), or null while they are worked out; `then` is called once they are there. */
  look(h, me, hands, then) {
    const only = f => [0, 1, 2, 3].map(i => i === me ? f(i) : []), wall = h.walls.reduce((a, w) => a + w.length, 0), held = h.hands.reduce((a, x, i) => a + (i === me ? 0 : x.length), 0);
    const pos = { hands: only(i => h.hands[i]), packs: h.packs, rivers: h.rivers, log: h.log, shown: h.shown, quan: h.quan }, key = JSON.stringify([h.walls, h.log.length, h.hands[me], me, hands]), hit = this.kept.get(key);
    if (hit?.l) return hit.l;
    if (hit) { hit.then = then; return null; }
    const x = { l: null, then }; this.kept.set(key, x); if (this.kept.size > 400) this.kept.delete(this.kept.keys().next().value);
    this.send({ look: { h: pos, me, hands, wall, held } }).then(l => { x.l = l; x.then(); }, () => this.kept.delete(key));
    return null;
  }
}
