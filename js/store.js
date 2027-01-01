// Records live in IndexedDB on the device and, when the page runs as a claude.ai artifact, in its private database too.
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const gone = r => ({ id: r.id, at: r.at, del: true, ...(r.v ? { v: r.v } : {}) });
/** Which copy of a hand wins; `v` goes up when a deleted hand is imported again. */
const rank = r => (r.v || 0) * 10 + (r.del ? 5 : r.an?.v || 0);

export class Store {
  constructor(onChange) { this.recs = new Map(); this.onChange = onChange; this.cloud = 'none'; this.dirty = new Set(); }
  async open() {
    try {
      const r = indexedDB.open('kdens-records', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('hands', { keyPath: 'id' });
      this.db = await req(r);
      for (const x of await req(this.db.transaction('hands').objectStore('hands').getAll())) this.recs.set(x.id, x);
    } catch (e) { this.localError = String(e?.message || e); }
    this.sync();
  }
  sync() { return this.syncing = this.pull(); }
  list() { return [...this.recs.values()].filter(r => !r.del); }
  async local(r) {
    this.recs.set(r.id, r);
    try { await req(this.db.transaction('hands', 'readwrite').objectStore('hands').put(r)); this.localError = null; }
    catch (e) { this.localError = String(e?.message || e); }
  }
  /** quiet: nothing on the page changes enough to draw it again. */
  async save(r, quiet) { await this.local(r); this.dirty.add(r.id); if (!quiet) this.onChange(); this.flush(); }
  /** Deletions leave a small marker so another device does not bring the hand back. */
  remove(r) { return this.save(gone(r)); }
  /** Deletes every hand, here and in the cloud. Waits for a running sync so hands from other devices go too. */
  async clear() {
    await Promise.race([this.syncing, sleep(8000)]);
    const all = this.list().map(gone);
    for (const r of all) { this.recs.set(r.id, r); this.dirty.add(r.id); }
    try {
      const tx = this.db.transaction('hands', 'readwrite'), os = tx.objectStore('hands');
      for (const r of all) os.put(r);
      await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error); });
      this.localError = null;
    } catch (e) { this.localError = String(e?.message || e); }
    this.onChange(); this.flush();
  }

  async pull() {
    if (!self.claude?.use) return;
    this.cloud = 'connecting'; this.onChange();
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]).catch(() => []);
    const id = await user?.id?.();
    if (!db || !id) { this.cloud = 'none'; return this.onChange(); }
    this.col = db.collection('data/users/' + id);
    try {
      const seen = new Map();
      for (let from = 0; ;) {
        const s = await this.col.where('at', '>=', from).orderBy('at').limit(500).get();
        const before = seen.size;
        for (const d of s.docs) seen.set(d.id, d.data());
        if (s.docs.length < 500 || seen.size === before) break;
        from = s.docs[s.docs.length - 1].data().at;
      }
      for (const [k, r] of seen) {
        const mine = this.recs.get(k);
        if (!mine || rank(r) > rank(mine)) await this.local(JSON.parse(JSON.stringify(r)));
      }
      for (const [k, r] of this.recs) if (!seen.has(k) || rank(r) > rank(seen.get(k))) this.dirty.add(k);
      this.cloud = 'ok';
    } catch (e) { this.cloud = 'error'; this.cloudError = e?.code || String(e); this.col = null; }
    this.onChange(); this.flush();
  }
  async flush() {
    if (!this.col || this.flushing) return;
    this.flushing = true;
    for (let fails = 0; this.dirty.size;) {
      const id = this.dirty.values().next().value, r = this.recs.get(id);
      this.dirty.delete(id);
      try { await this.col.doc(id).set(r); this.cloud = 'ok'; fails = 0; await sleep(60); }
      catch (e) {
        this.dirty.add(id); this.cloudError = e?.code || String(e);
        if (++fails > 4 || ['quota_exceeded', 'revoked', 'not_granted', 'invalid_argument'].includes(e?.code)) { this.cloud = 'error'; break; }
        await sleep(1000 * 2 ** fails);
      }
    }
    this.flushing = false; this.onChange();
  }
}
