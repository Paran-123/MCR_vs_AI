// The page's side of reviewer.js.
const at = p => new URL(p, import.meta.url).href;
export class Desk {
  constructor(ai) { this.ai = ai; this.jobs = new Map(); this.seq = 0; this.kept = new Map(); this.hold = false; }
  start() {
    if (this.w) return;
    const w = this.w = new Worker(new URL('./reviewer.js?v=14b7c768', import.meta.url), { type: 'module' });
    w.onerror = e => { w.terminate(); this.w = null; const l = [...this.jobs.values()]; this.jobs.clear(); l.forEach(j => j.no(new Error(e.message || '検討を始められませんでした'))); };
    w.onmessage = ({ data: d }) => {
      if (d.ask) return this.ai.probs(...d.probs, 2).then(p => w.postMessage({ answer: d.ask, p }), e => w.postMessage({ answer: d.ask, error: e.message }));
      const j = this.jobs.get(d.id); if (!j) return;
      if (d.p != null) return j.tick(d.p); if (d.part) return j.part(...d.part);
      this.jobs.delete(d.id); if (d.error) j.no(new Error(d.error)); else j.ok(d.an ?? d.looked);
    };
    w.postMessage({ init: { rules: at('../mcr.wasm?v=4'), estimates: at('../estimates.bin?v=1') } });
    if (this.hold) w.postMessage({ hold: true });
  }
  send(m, tick, part) { this.start(); return new Promise((ok, no) => { const id = m.id ?? 'q' + ++this.seq; this.jobs.set(id, { ok, no, tick, part }); this.w.postMessage({ ...m, id }); }); }
  /** quiet: nobody waits for it. */
  review(rec, quiet, tick, part) { return this.send({ id: rec.id, rec, quiet }, tick, part); }
  /** Somebody is using the page: what nobody waits for pauses for a moment. */
  touch() { if (this.jobs.size) this.w?.postMessage({ rest: 1500 }); }
  hurry(id) { this.w?.postMessage({ hurry: id }); }
  setHold(v) { if (v === this.hold) return; this.hold = v; this.w?.postMessage({ hold: v }); }
  /** eight() of outlook.js for some hands at one moment: the list, or null while it is worked out; `then` is called once it is there. */
  look(h, me, hands, then) {
    const pos = { packs: h.packs.map((p, i) => i === me ? p : []), hands: h.hands.map((x, i) => i === me ? x : []), shown: h.shown, quan: h.quan, log: { length: 0 } };
    const key = JSON.stringify([pos.packs[me], pos.hands[me], [...pos.shown], pos.quan, me, hands]), hit = this.kept.get(key);
    if (hit?.l) return hit.l;
    if (hit) { hit.then = then; return null; }
    const x = { l: null, then }; this.kept.set(key, x); if (this.kept.size > 400) this.kept.delete(this.kept.keys().next().value);
    this.send({ look: { h: pos, me, hands } }).then(l => { x.l = l; x.then(); }, () => this.kept.delete(key));
    return null;
  }
}
