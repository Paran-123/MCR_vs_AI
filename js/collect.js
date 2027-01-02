// Sends finished hands and a visit count to the site owner's private store. Only on the public site; hands only after the player agreed on the first screen, and from then on by themselves.
// The store takes data in and gives nothing back (tools/collect.sql): what was sent can be read by the owner alone.
export const STORE = { url: 'https://dwdqihignpqjmzmmmgxn.supabase.co', key: 'sb_publishable_Y5J2j__NjofQlpGMW50Okg_6abNG85e', host: 'paran-123.github.io' };   // the publishable key may be public: it can only add
import { lean } from './situ.js?v=869e23b0';
const KEY = 'share', BATCH = 20, TERMS = 4;   // TERMS goes up when players have to be asked again
/** Where the law asks for a yes before an id is kept on the device (EU, UK and neighbours), by time zone: nothing is sent there without one. */
export const strict = (zone = Intl.DateTimeFormat().resolvedOptions().timeZone) => /^(Europe\/|Atlantic\/(Azores|Canary|Faroe|Faeroe|Madeira|Reykjavik)|Asia\/(Nicosia|Famagusta)|Arctic\/|Africa\/Ceuta|GB|Eire|CET|EET|WET|MET)/.test(zone || '');
const rnd = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
/** A player's name: at most 12 letters, without line breaks or marks that turn the text around. */
const letters = s => Intl.Segmenter ? [...new Intl.Segmenter('ja').segment(s)].map(x => x.segment) : [...s];
export const nameOf = s => letters(String(s ?? '').normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, '').trim()).slice(0, 12).join('').slice(0, 60).trim();
/** What leaves the device for one hand: the game itself, the name the player chose, if any, and the review in short once it is there. Nothing about the device. */
export const parcel = (r, name) => ({ id: r.id, ...(name ? { name } : {}), match: r.match, no: r.no, len: r.len, at: r.at, quan: r.quan, seat: r.seat, walls: r.walls, moves: r.moves, ...(r.an?.v >= 5 ? { an: { v: r.an.v, s: r.an.shadow.result.scores[r.seat], c: 1, l: lean(r.an) } } : {}) });
const stage = r => r.an?.v >= 5 ? 2 : 1;

export class Collect {
  /** ls: {get, set}; list: () => hand records */
  constructor(ls, list, store = STORE, host = location.hostname, call, ask = strict()) {
    this.strict = ask;
    this.ls = ls; this.list = list; this.store = store; this.on = !!store.url && host === store.host;
    this.s = { ok: null, id: null, sent: {}, seen: null, from: 0, read: false, ...ls.get(KEY, {}) };
    if (this.s.read === true && Object.keys(this.s.sent).length) this.s.may = true;   // sent while the notice said it could be deleted
    // keepalive lets the last hand out while the page closes; browsers allow it for small bodies only
    this.call = call ?? ((name, body) => fetch(`${store.url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: store.key, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout?.(20000), referrerPolicy: 'no-referrer', credentials: 'omit', keepalive: (body.hands?.length ?? 0) < 3 }).then(r => { if (!r.ok) throw Object.assign(new Error('store ' + r.status), { status: r.status }); }));
  }
  save() { this.ls.set(KEY, this.s); }
  /** true until the player answered. */
  get ask() { return this.on && this.s.ok !== false && this.s.read !== TERMS; }
  /** Whether stopping also deletes what was sent: where the law gives that right, or where it was promised. */
  get erases() { return this.strict || !!this.s.may; }
  /** ok: may send; all: also the hands from before the answer. */
  answer(ok, all = false, now = Date.now()) {
    if (ok && !this.s.ok) this.s.from = now;
    if (ok && all) this.s.from = 0;
    this.s.ok = ok; this.s.read = TERMS; if (ok) this.s.id ??= rnd(); this.save(); return this.flush();
  }
  /** Hands on this device from before the answer, which stay here unless the player sends them. */
  get older() { return this.s.ok && this.s.from ? this.list().filter(r => r.at < this.s.from).length : 0; }
  /** One count per device and day, without any id: only whether the device was here before. */
  async visit(now = new Date()) {
    if (!this.on || this.visiting || this.strict && !this.s.ok) return;
    const day = new Date(+now + 9 * 36e5).toISOString().slice(0, 10);                                // Japanese date
    if (this.s.seen === day) return;
    this.visiting = true;
    try { await this.call('visit', { fresh: this.s.seen == null }); this.s.seen = day; this.save(); } catch { /* next time */ }
    this.visiting = false;
  }
  /** Sends what has not been sent yet; whatever fails waits for the next hand or visit. */
  flush() { return this.flushing ??= this.run().finally(() => { this.flushing = null; }); }
  async run() {
    while (this.on && this.s.ok && !this.ask) {
      const todo = this.list().filter(r => r.at >= this.s.from && (this.s.sent[r.id] ?? 0) < stage(r)).slice(0, BATCH);
      if (!todo.length) return;
      const now = todo.map(r => [r.id, stage(r)]);
      try { await this.call('send', { player: this.s.id, hands: todo.map(r => parcel(r, this.name?.())) }); } catch { return; }
      if (!this.s.ok) return;
      for (const [id, n] of now) this.s.sent[id] = n; this.save();
    }
  }
  /** Stops. What was sent stays with the owner, except where `erases`. */
  async stop() {
    const id = this.s.id;
    this.s.ok = false; this.s.read = TERMS; this.save(); await this.flushing;
    if (!this.erases) return;
    if (id) await this.call('forget', { player: id });                                             // throws when it could not be done
    Object.assign(this.s, { id: null, sent: {}, may: false }); this.save();
  }
}
