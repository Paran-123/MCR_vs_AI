// kdens3 = mean of the three students' softmax over the legal moves, argmax to play.
import { softmax } from './net-core.js';
const files = [0, 1, 2].map(i => new URL(`../weights/kdens${i}.bin`, import.meta.url).href);

export class AI {
  constructor(onStatus) {
    this.onStatus = onStatus; this.state = 'idle'; this.progress = [0, 0, 0];
    this.queue = [[], [], []]; this.cache = new Map(); this.hold = false; this.seq = 0; this.ms = 0;
  }
  load() {
    if (this.state === 'loading' || this.state === 'ready') return this.loading;
    this.state = 'loading'; this.error = null; this.progress = [0, 0, 0];
    this.workers?.forEach(w => w.terminate());
    this.loading = Promise.all(files.map((url, i) => new Promise((ok, no) => {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      (this.workers ??= [])[i] = w;
      w.onerror = e => no(new Error(e.message || 'AIを起動できませんでした'));
      w.onmessage = ({ data }) => {
        if (data.error) no(new Error(data.error));
        else if (data.ready) ok();
        else if (data.progress) { this.progress[i] = data.progress; this.onStatus(); }
      };
      w.postMessage({ init: true, fma: new URL('../mcr-fma.wasm', import.meta.url).href, wasm: new URL('../mcr.wasm', import.meta.url).href, url, key: 'kdens3-' + i });
    }))).then(() => {
      this.workers.forEach((w, i) => {
        w.onmessage = ({ data }) => data.error ? this.fail(data.error) : this.got(i, data);
        w.onerror = e => this.fail(e.message);
      });
      this.state = 'ready'; this.onStatus(); this.pump();
    }, e => { this.fail(e.message); throw e; });
    this.loading.catch(() => {});
    this.onStatus();
    return this.loading;
  }
  fail(msg) {
    this.state = 'error'; this.error = msg;
    const j = this.job; this.job = null;
    [j, ...this.queue.flat()].forEach(x => { if (x) { this.cache.delete(x.key); x.no(new Error(msg)); } });
    this.queue = [[], [], []];
    this.onStatus();
  }
  /**
   * The three students' logits for one observation. The observation of a seat only changes when its own hand does,
   * so one run answers every call decision until then; results are cached by observation.
   * level 0: the live game needs it now, 1: likely needed soon, 2: background review (paused while `hold`).
   */
  logits(obs, level = 0) {
    const key = String.fromCharCode(...obs), hit = this.cache.get(key);
    if (hit) {
      if (level < hit.level && !hit.done) {
        const q = this.queue[hit.level], i = q.indexOf(hit);
        if (i >= 0) { q.splice(i, 1); this.queue[level].push(hit); hit.level = level; this.pump(); }
      }
      return hit.promise;
    }
    const j = { key, level, obs: obs.slice(), parts: [], n: 0 };
    j.promise = new Promise((ok, no) => { j.ok = ok; j.no = no; });
    j.promise.catch(() => {});
    this.cache.set(key, j); this.queue[level].push(j);
    if (this.cache.size > 1500) for (const [k, v] of this.cache) if (v.done) { this.cache.delete(k); break; }
    if (this.state === 'ready') this.pump(); else this.load();
    return j.promise;
  }
  /** Forget guesses that did not come true. */
  dropGuesses() { for (const j of this.queue[1]) this.cache.delete(j.key); this.queue[1] = []; }
  setHold(v) { this.hold = v; if (!v) this.pump(); }
  pump() {
    if (this.job || this.state !== 'ready') return;
    const j = this.job = this.queue[0].shift() ?? this.queue[1].shift() ?? (this.hold ? undefined : this.queue[2].shift());
    if (!j) return;
    j.id = ++this.seq; j.t = performance.now();
    this.workers.forEach(w => w.postMessage({ id: j.id, obs: j.obs }));
  }
  got(i, { id, p }) {
    const j = this.job;
    if (!j || j.id !== id) return;
    j.parts[i] = p;
    if (++j.n < 3) return;
    this.ms = performance.now() - j.t; this.job = null; j.done = true; j.obs = null;
    j.ok(j.parts); this.pump();
  }
  /** Probabilities over `legal`, in order. */
  async probs(obs, legal, level = 0) {
    if (legal.length === 1) return [1];
    const p = (await this.logits(obs, level)).map(o => softmax(o, legal));
    return legal.map((_, k) => (p[0][k] + p[1][k] + p[2][k]) / 3);
  }
  async choose(obs, legal, level) {
    const p = await this.probs(obs, legal, level);
    return legal[p.indexOf(Math.max(...p))];
  }
}
