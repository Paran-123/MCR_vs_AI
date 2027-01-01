// kdens3 = mean of the three students' softmax over the legal moves, argmax to play.
import { softmax } from './net-core.js?v=c1978de3';
const at = p => new URL(p, import.meta.url).href;
const files = [0, 1, 2].map(i => new URL(`../weights/kdens${i}.z`, import.meta.url).href);

export class AI {
  constructor(onStatus) {
    this.onStatus = onStatus; this.state = 'idle'; this.progress = [0, 0, 0];
    this.queue = [[], [], []]; this.cache = new Map(); this.hold = false; this.seq = 0; this.ms = 0; this.busy = [];
  }
  load() {
    if (this.state === 'loading' || this.state === 'ready') return this.loading;
    this.state = 'loading'; this.error = null; this.progress = [0, 0, 0];
    this.workers?.forEach(w => w.terminate());
    this.loading = Promise.all(files.map((url, i) => new Promise((ok, no) => {
      const w = new Worker(new URL('./worker.js?v=c1978de3', import.meta.url), { type: 'module' });
      (this.workers ??= [])[i] = w;
      w.onerror = e => no(new Error(e.message || 'AIを起動できませんでした'));
      w.onmessage = ({ data }) => {
        if (data.error) no(new Error(data.error));
        else if (data.ready) ok();
        else if (data.progress) { this.progress[i] = data.progress; this.onStatus(); }
      };
      w.postMessage({ init: true, fma: at('../mcr-fma.wasm?v=3'), wasm: at('../mcr.wasm?v=3'), url, key: 'kdens3-' + i, hidden: i === 0 });
    }))).then(() => {
      this.workers.forEach((w, i) => {
        w.onmessage = ({ data }) => data.error ? this.fail(data.error) : this.got(i, data);
        w.onerror = e => this.fail(e.message);
      });
      this.busy = []; this.state = 'ready'; this.onStatus(); this.pump();
    }, e => { this.fail(e.message); throw e; });
    this.loading.catch(() => {});
    this.onStatus();
    return this.loading;
  }
  fail(msg) {
    this.state = 'error'; this.error = msg;
    const now = this.busy; this.busy = [];
    new Set([...now, ...this.queue.flat()]).forEach(x => { if (x) { this.cache.delete(x.key); x.no(new Error(msg)); } });
    this.queue = [[], [], []];
    this.onStatus();
  }
  /**
   * The three students' logits for one observation. The observation of a seat only changes when its own hand does,
   * so one run answers every call decision until then; results are cached by observation.
   * solo: only student 0, for its hidden layer.
   * level 0: the live game needs it now, 1: likely needed soon, 2: background review (paused while `hold`).
   */
  logits(obs, level = 0, solo = false) {
    const id = String.fromCharCode(...obs), full = this.cache.get(id), key = solo && !full ? '0' + id : id, hit = this.cache.get(key);
    if (hit) {
      if (level < hit.level && !hit.done) {
        const q = this.queue[hit.level], i = q.indexOf(hit);
        if (i >= 0) { q.splice(i, 1); this.queue[level].push(hit); hit.level = level; this.pump(); }
      }
      return hit.promise;
    }
    const j = { key, level, obs: obs.slice(), parts: [], todo: solo ? [0] : [0, 1, 2], left: solo ? 1 : 3, solo };
    j.promise = new Promise((ok, no) => { j.ok = ok; j.no = no; });
    j.promise.catch(() => {});
    this.cache.set(key, j); this.queue[level].push(j);
    if (this.cache.size > 1500) for (const [k, v] of this.cache) if (v.done) { this.cache.delete(k); break; }
    if (this.state === 'ready') this.pump(); else this.load();
    return j.promise;
  }
  /** Forget guesses that did not come true. */
  dropGuesses() { this.queue[1] = this.queue[1].filter(j => j.left > j.todo.length || (this.cache.delete(j.key), false)); }
  setHold(v) { this.hold = v; if (!v) { this.pump(); this.freed?.forEach(f => f()); this.freed = null; } }
  /** Resolves when no live hand needs the processor. */
  free() { return this.hold ? new Promise(ok => (this.freed ??= []).push(ok)) : Promise.resolve(); }
  /** Every idle student takes the most urgent observation it has not seen yet; the students do not wait for each other. */
  pump() {
    if (this.state !== 'ready') return;
    for (const [i, w] of this.workers.entries()) {
      if (this.busy[i]) continue;
      let j;
      for (let l = 0; l < (this.hold ? 2 : 3) && !j; l++) j = this.queue[l].find(x => x.todo.includes(i));
      if (!j) continue;
      this.busy[i] = j; j.t ??= performance.now();
      j.todo.splice(j.todo.indexOf(i), 1);
      if (!j.todo.length) { const q = this.queue[j.level]; q.splice(q.indexOf(j), 1); }
      w.postMessage({ id: ++this.seq, obs: j.obs });
    }
  }
  got(i, { p, hid }) {
    const j = this.busy[i];
    this.busy[i] = null;
    if (j) {
      j.parts[i] = p; if (hid) j.parts.hidden = hid;
      if (!--j.left) { if (!j.solo) this.ms = performance.now() - j.t; j.done = true; j.obs = null; j.ok(j.parts); }
    }
    this.pump();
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

/**
 * The kdens authors' deal-in model (dealin_pc_v2): the chance that someone wins on a tile if it is discarded now.
 * Loaded on the first review only, and dropped again when it has been idle for a while to give the memory back.
 */
export class Risk {
  constructor(ai) { this.ai = ai; this.seq = 0; this.progress = 0; }
  load() {
    return this.loading ??= new Promise((ok, no) => {
      const w = this.w = new Worker(at('./worker.js?v=c1978de3'), { type: 'module' });
      this.wait = new Map();
      const fail = m => { this.close(); no(new Error(m)); };
      w.onerror = e => fail(e.message || '放銃モデルを起動できませんでした');
      w.onmessage = ({ data }) => {
        if (data.error) fail(data.error);
        else if (data.ready) ok();
        else if (data.progress) this.progress = data.progress;
        else { this.wait.get(data.id)?.ok(data.p[0]); this.wait.delete(data.id); }
      };
      w.postMessage({ init: true, fma: at('../mcr-fma.wasm?v=3'), wasm: at('../mcr.wasm?v=3'), url: at('../weights/dealin.z'), key: 'dealin-pc-v2-s0', planes: 39, outputs: 1 });
    });
  }
  close() { this.w?.terminate(); this.w = this.loading = null; this.wait?.forEach(x => x.no(new Error('放銃モデルが止まりました'))); this.wait?.clear(); }
  /** Probabilities for each of `tiles`. */
  of(obs, tiles) { const p = (this.tail ?? Promise.resolve()).then(() => this.run(obs, tiles)); this.tail = p.catch(() => {}); return p; }
  async run(obs, tiles) {
    clearTimeout(this.idle);
    await this.load();
    const o = new Uint8Array(39 * 36), out = [];
    o.set(obs);
    for (const t of tiles) {
      await this.ai.free();
      o.fill(0, 38 * 36); o[38 * 36 + t] = 1;
      const id = ++this.seq, z = await new Promise((ok, no) => { this.wait.set(id, { ok, no }); this.w.postMessage({ id, obs: o }); });
      out.push(1 / (1 + Math.exp(-z)));
    }
    clearTimeout(this.idle); this.idle = setTimeout(() => this.close(), 60000);
    return out;
  }
}
