// Works out the owner's figures away from the page (a module worker), so that the page never stalls. The page asks for what it shows; that comes first.
// What was found per hand (slow) is kept in this browser until signing out, so a later visit only works on new hands.
import { Rules } from './engine.js?v=fff3ce38';
import { cache, spots } from './situ.js?v=fff3ce38';
import { factCache, facts, setModels } from './stats.js?v=fff3ce38';
import { Models } from './models.js?v=fff3ce38';
import { clean, lucky, people, setRules, strength, style, fans, weak, links, versus, vary, ranks, pair, table, places, why, splits, chances, versusAI } from './report.js?v=fff3ce38';

const VER = new URL(import.meta.url).search || 'dev', DAY = 864e5, pause = () => new Promise(r => setTimeout(r)), rows = new Map();
let rules = null, all = null, names = null, run = 0, kept = new Map(), picked = new Map(), saved = -1, busy = Promise.resolve();
const db = () => new Promise((ok, no) => { const q = indexedDB.open('owner-analysis', 1); q.onupgradeneeded = () => q.result.createObjectStore('rows'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
async function recall() {
  try { const d = await db(), q = d.transaction('rows').objectStore('rows').get('all'), v = await new Promise(r => { q.onsuccess = () => r(q.result); q.onerror = () => r(null); }); d.close(); if (v?.ver === VER) { for (const [k, x] of v.rows) cache.set(k, x); for (const [k, x] of v.facts ?? []) factCache.set(k, x); } } catch { /* only slower */ }
  saved = cache.size + factCache.size;
}
async function remember() {
  const n = cache.size + factCache.size; if (n === saved) return; saved = n;
  try { const d = await db(), t = d.transaction('rows', 'readwrite'); t.objectStore('rows').put({ ver: VER, rows: [...cache], facts: [...factCache] }, 'all'); await new Promise(r => { t.oncomplete = t.onerror = t.onabort = r; }); d.close(); } catch { /* only slower */ }
}
const get = u => fetch(new URL(u, import.meta.url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)));
const start = (async () => { [rules] = await Promise.all([fetch(new URL('../mcr.wasm', import.meta.url)).then(r => r.arrayBuffer()).then(b => Rules.load(b)), recall(), get('../estimates.bin?v=2').then(b => setModels(new Models(b))).catch(() => {})]); setRules(rules); })();

/** f over the hands in slices: new questions get in between, and the page hears how far it is. */
async function each(l, f, c) { let t = performance.now(); for (let i = 0; i < l.length; i++) { f(l[i]); if (performance.now() - t > 80) { c.tell(i / l.length); await pause(); c.stop(); t = performance.now(); } } }
const look = (c, hs) => each(hs.filter(h => !factCache.has(h.id)), h => facts(rules, h), c), study = (c, hs) => each(hs.filter(h => h.an), h => spots(rules, h), c);
const plain = U => ({ many: U.many, eff: U.eff, k: U.k }), slim = l => l.map(({ h, r }) => ({ h: { id: h.id, at: h.at }, r: { k: r.k, turn: r.turn, act: r.act, best: r.best, loss: r.loss } })), brief = l => l.map(h => h.id);
const thin = x => x && { ...x, list: x.list.map(k => ({ ...k, cases: slim(k.cases) })) };
/** name: [what it needs first, how it is worked out]. c: {hs, rest, who, R, a, b} */
const STEPS = {
  strength: [[], c => { const s = strength(c.hs); return { ...s, U: plain(s.U) }; }],
  peer: [[], c => { const S = strength(c.span); return { S: { sk: S.sk }, x: S.sk?.list.find(x => x.id === c.who) }; }],
  style: [[], async c => { await look(c, c.hs); const s = style(rules, c.hs); return { ...s, U: plain(s.U) }; }],
  ai: [['strength'], c => versusAI(c.hs, strength(c.hs))],
  fans: [[], c => { const f = fans(c.hs); return { ...f, U: plain(f.U) }; }],
  weak: [[], async c => { await study(c, c.hs); const w = await weak(rules, c.hs); if (w.cost) { w.cost.big = []; for (const k of w.cost.kinds) { k.bad = slim(k.bad); k.good = slim(k.good); } for (const x of w.habits) x.cases = slim(x.cases); } return w; }],
  versus: [[], async c => { await look(c, c.span); await study(c, c.span); return versus(rules, c.hs, c.rest); }],
  ranks: [['strength'], c => c.R.strength.sk ? ranks(c.R.strength.sk) : null],
  chances: [['strength'], c => c.R.strength.sk ? chances(c.R.strength.sk) : null],
  vary: [[], async c => { await look(c, c.hs); await study(c, c.hs); return vary(rules, c.hs, lucky(c.hs).score, c.stop); }],
  links: [[], async c => { await look(c, c.hs); await study(c, c.hs); return links(c.hs); }],
  quick: [['strength'], async c => { await look(c, c.hs); return table(rules, c.hs, c.R.strength.sk, false); }],
  table: [['strength'], async c => { await look(c, c.hs); await study(c, c.hs); return table(rules, c.hs, c.R.strength.sk); }],
  places: [[], c => places(c.hs)],
  sums: [[], async c => { await study(c, c.hs); return new Map(c.hs.filter(h => h.an).map(h => { const q = spots(rules, h); return [h.id, [q.length ? q.filter(x => x.same).length / q.length : null, q.reduce((t, x) => t + (x.same ? 0 : x.loss ?? 0), 0)]]; })); }],
  splits: [['strength'], async c => { await study(c, c.hs); return splits(rules, c.hs, c.R.strength.sk); }],
};
// what depends on the people picked on the page
const PICKED = {
  duels: async c => { await look(c, c.hs); await study(c, c.hs); const { A, B, ...x } = pair(rules, c.hs, c.R.strength.sk, c.a, c.b); return { ...x, choices: thin(x.choices) }; },
  whys: async c => { await look(c, c.hs); await study(c, c.hs); const w = why(rules, c.hs, c.a); return { ...w, choices: thin(w.choices), won: brief(w.won), fed: brief(w.fed) }; },
};
async function answer(q) {
  const me = ++run, c0 = { stop: () => { if (me !== run) throw 0; }, tell: p => postMessage({ n: q.n, part: p }) };
  await start; if (!all) return;
  const key = q.days + '|' + q.who, from = q.from; if (!kept.has(key)) kept.set(key, {});
  const R = kept.get(key), pick = k => { if (!picked.has(k)) { const span = all.filter(h => h.at >= from); picked.set(k, { span, hs: q.who ? span.filter(h => h.player === q.who) : span, rest: span.filter(h => h.player !== q.who) }); } return picked.get(k); }, c = { ...c0, ...pick(key + '|' + from), who: q.who, R, a: q.a, b: q.b };
  const step = async name => { const [need, f] = STEPS[name]; if (!(name in R)) { for (const n of need) await step(n); await pause(); c.stop(); const v = await f(c); c.stop(); R[name] = v; } };
  const give = (name, v, id) => postMessage({ n: q.n, key, name, id, v });
  try {
    for (const name of q.want) { await step(name); give(name, R[name]); }
    for (const [name, id] of q.pick ?? []) { const m = R[name] ??= new Map(); await step('strength'); if (!m.has(id)) { await pause(); c.stop(); const v = await PICKED[name](c); c.stop(); m.set(id, v); } give(name, m.get(id), id); }
    postMessage({ n: q.n, done: true }); await remember();
    // the other pages of the same set, so that going there takes no time
    for (const name of q.then ?? []) { c.tell = () => {}; await step(name); give(name, R[name]); } await remember();
  } catch (e) { if (e) { console.error(e); if (me === run) postMessage({ n: q.n, error: String(e?.message ?? e) }); } }
}
async function take({ put, reset, from }) {
  run++; await start; if (reset) rows.clear(); for (const r of put) rows.set(r.player + r.id, r);
  const c = await clean(rules, [...rows.values()], p => postMessage({ checked: p }));
  all = c.hs; kept = new Map(); picked = new Map(); postMessage({ all, bad: c.bad, stamp: from });
}
onmessage = ({ data: d }) => { if (d.put) busy = busy.then(() => take(d)).catch(e => postMessage({ failed: String(e?.message ?? e) })); else { const at = ++run; busy = busy.then(() => at === run ? answer(d) : null); } };
