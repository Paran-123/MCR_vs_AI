// Sends finished hands and a visit count to the site owner's private store. Only on the public site, and hands only after the player agreed.
// The store takes data in and gives nothing back (tools/collect.sql): what was sent can be read by the owner alone.
export const STORE = { url: '', key: '', host: 'paran-123.github.io' };   // the publishable key may be public: it can only add
import { lean } from './situ.js?v=9647522c';
const KEY = 'share', BATCH = 20;
const rnd = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
/** What leaves the device for one hand: the game itself and, once it is there, its review in short. No name, nothing about the device. */
export const parcel = r => ({ id: r.id, match: r.match, no: r.no, len: r.len, at: r.at, quan: r.quan, seat: r.seat, walls: r.walls, moves: r.moves, ...(r.an?.v >= 5 ? { an: { v: r.an.v, s: r.an.shadow.result.scores[r.seat], l: lean(r.an) } } : {}) });
const stage = r => r.an?.v >= 5 ? 2 : 1;

export class Collect {
  /** ls: {get, set}; list: () => hand records */
  constructor(ls, list, store = STORE, host = location.hostname, call) {
    this.ls = ls; this.list = list; this.store = store; this.on = !!store.url && host === store.host;
    this.s = { ok: null, id: null, sent: {}, seen: null, ...ls.get(KEY, {}) };
    // keepalive lets the last hand out while the page closes; browsers allow it for small bodies only
    this.call = call ?? ((name, body) => fetch(`${store.url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: store.key, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout?.(20000), referrerPolicy: 'no-referrer', credentials: 'omit', keepalive: (body.hands?.length ?? 0) < 3 }).then(r => { if (!r.ok) throw Object.assign(new Error('store ' + r.status), { status: r.status }); }));
  }
  save() { this.ls.set(KEY, this.s); }
  /** true once the player has to be asked. */
  get ask() { return this.on && this.s.ok == null; }
  answer(ok) { this.s.ok = ok; if (ok) this.s.id ??= rnd(); this.save(); return this.flush(); }
  /** One count per device and day, without any id: only whether the device was here before. */
  async visit(now = new Date()) {
    if (!this.on || this.visiting) return;
    const day = new Date(+now + 9 * 36e5).toISOString().slice(0, 10);                                // Japanese date
    if (this.s.seen === day) return;
    this.visiting = true;
    try { await this.call('visit', { fresh: this.s.seen == null }); this.s.seen = day; this.save(); } catch { /* next time */ }
    this.visiting = false;
  }
  /** Sends what has not been sent yet; whatever fails waits for the next hand or visit. */
  flush() { return this.flushing ??= this.run().finally(() => { this.flushing = null; }); }
  async run() {
    while (this.on && this.s.ok) {
      const todo = this.list().filter(r => (this.s.sent[r.id] ?? 0) < stage(r)).slice(0, BATCH);
      if (!todo.length) return;
      const now = todo.map(r => [r.id, stage(r)]);
      try { await this.call('send', { player: this.s.id, hands: todo.map(parcel) }); } catch { return; }
      if (!this.s.ok) return;
      for (const [id, n] of now) this.s.sent[id] = n; this.save();
    }
  }
  /** Stops, and takes back everything this device sent. */
  async stop() {
    const id = this.s.id;
    this.s.ok = false; this.save(); await this.flushing;
    if (id) await this.call('forget', { player: id });                                             // throws when it could not be done
    Object.assign(this.s, { id: null, sent: {} }); this.save();
  }
}
