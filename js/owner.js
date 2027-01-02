// The owner's page: signs in to the store and shows the report. What protects the data is the store itself (tools/collect.sql):
// it gives rows to the owner's sign-in only, so this page can be public without showing anything.
import { STORE, parcel, nameOf } from './collect.js?v=869e23b0';
import { Rules } from './engine.js?v=869e23b0';
import { brief, seed } from './situ.js?v=869e23b0';
import { AN_V } from './analysis.js?v=869e23b0';
import { people, standing, called } from './report.js?v=869e23b0';
import { pages, sheets, wire } from './owner-pages.js?v=869e23b0';

const main = document.getElementById('main'), KEY = 'owner-session', $ = s => main.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const keep = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, set(v) { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch { /* private mode: signed in until the page closes */ } } };
let session = keep.get(), all = null, visits = [], bad = 0, names = null, days = 0, run = 0, rules = null;

class Out extends Error {}
async function ask(path, o = {}) {
  let r;
  try { r = await fetch(STORE.url + path, { ...o, headers: { apikey: STORE.key, 'content-type': 'application/json', ...o.headers }, credentials: 'omit', signal: AbortSignal.timeout?.(30000) }); } catch { throw new Error('保存場所に接続できません。通信を確かめてください。1週間以上使っていなかった場合は、Supabaseの画面で再開が必要なことがあります。'); }
  const b = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(b?.error_description || b?.msg || b?.message || '保存場所のエラー ' + r.status), { status: r.status, code: b?.error_code || b?.code });
  return b;
}
const take = s => { session = { a: s.access_token, r: s.refresh_token, until: Date.now() + (s.expires_in - 60) * 1000 }; keep.set(session); };
async function token() {
  if (!session) throw new Out();
  if (Date.now() > session.until) try { take(await ask('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: session.r }) })); } catch (e) { if (!e.status) throw e; session = null; keep.set(null); throw new Out(); }
  return session.a;
}
const read = async path => { try { return await ask('/rest/v1/' + path, { headers: { authorization: 'Bearer ' + await token() } }); } catch (e) { if (e.status === 401) { session = null; keep.set(null); throw new Out(); } throw e; } };

function login(msg = '') {
  document.body.classList.remove('watching');
  all = null; done = new Map();
  main.innerHTML = `<form class="login"><h1>管理サイト</h1><p class="soft">作者だけがログインできます。</p><label>メールアドレス<input type="email" name="email" autocomplete="username" required></label><label>パスワード<input type="password" name="password" autocomplete="current-password" required></label><p class="err" role="alert">${esc(msg)}</p><button class="pri">ログイン</button></form>`;
  $('form').onsubmit = async e => {
    e.preventDefault(); const f = e.target, b = f.querySelector('button'); b.disabled = true; $('.err').textContent = '';
    try { take(await ask('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: f.email.value.trim(), password: f.password.value }) })); load(); } catch (x) { b.disabled = false; $('.err').textContent = x.code === 'invalid_credentials' ? 'メールアドレスかパスワードが違います。' : x.code === 'email_not_confirmed' ? 'このユーザーはまだ確認されていません。Supabaseで「Auto Confirm User」にチェックを入れて作り直してください。' : x.status === 429 ? '試した回数が多すぎます。しばらく待ってからもう一度試してください。' : x.message; }
  };
}
const busy = t => { const e = $('#body'); if (e) e.innerHTML = `<p class="soft" role="status">${esc(t)}</p>`; else main.innerHTML = `<p class="soft" role="status">${esc(t)}</p>`; };
const rows = new Map(), EVERY = 60000; let last = null, loading = null, at = null;
const overview = async () => { const o = await ask('/rest/v1/rpc/overview', { method: 'POST', body: '{}', headers: { authorization: 'Bearer ' + await token() } }).catch(e => { if (e.status === 401) { session = null; keep.set(null); throw new Out(); } throw e; }); if (!o.owner) { await leave(); throw new Out('このユーザーには見る権限がありません。'); } return o; };
/** Reviews with estimates of an older version are worked out again here; the store keeps what was sent. By row: the new short review. */
const renewed = new Map(), better = r => { const an = renewed.get(r.player + r.id); return an && !(r.data.an?.v >= AN_V) ? { ...r, data: { ...r.data, an } } : r; };
let put = [], reset = true;   // what the worker has not heard of yet
/** Brings what changed since the last time; everything when hands were taken back in between. */
async function pull(o, tell) {
  const N = 1000, get = async from => { let n = 0; for (let after = null; ; ) { const p = await read(`hands?select=player,id,changed,data&order=changed,player,id&limit=${N}` + (after ? `&or=(changed.gt."${after.changed}",and(changed.eq."${after.changed}",or(player.gt.${after.player},and(player.eq.${after.player},id.gt.${after.id}))))`.replaceAll('+', '%2B') : from ? `&changed=gte.${encodeURIComponent(from)}` : '')); for (const r of p) { rows.set(r.player + r.id, r); put.push(r); } tell?.(n += p.length); if (p.length < N) return; after = p.at(-1); } };
  // two minutes of overlap: a hand can be written a little after its time stamp
  if (last) await get(new Date(Date.parse(last) - 120000).toISOString());
  if (!last || rows.size !== o.hands) { rows.clear(); put = []; reset = true; await get(); }
  last = o.changed; pack();
}
async function load(quiet = false) {
  if (loading) return loading;
  return loading = (async () => {
    try {
      if (!quiet && !all) busy('読み込み中…');
      const o = await overview(), moved0 = !all || o.hands !== rows.size || o.changed !== last, fresh = moved0 || put.length > 0;
      if (fresh && !last) await unpack();
      if (moved0) await pull(o, all ? null : n => busy(`読み込み中… ${n}局`));
      const v = await read('visits?select=day,devices,fresh&order=day.desc&limit=1000').then(v => v.reverse()), moved = JSON.stringify(v) !== JSON.stringify(visits); visits = v;
      if (fresh) {
        rules ??= await Rules.load(await (await fetch(new URL('../mcr.wasm', import.meta.url))).arrayBuffer());
        if (!all) busy('対局を確認中…');
        const c = await brain.take(all ? null : p => busy(`対局を確認中… ${Math.round(p * 100)}%`)); if (!session) return;
        all = c.all; bad = c.bad;   // names by who came first, so that a name (and a link to it) stays the same while hands come in
        names = new Map(); for (const h of all) if (!names.has(h.player)) names.set(h.player, 'P' + (names.size + 1));
        nick = called(all, h => rows.get(h.from + h.id)?.data.name, names);
        ids = new Map([...names].map(x => [x[1], x[0]])); stale = done; done = new Map(); spans = new Map(); warm = !done0; done0 = true;
      }
      at = new Date();
      if (!$('#days')) frame(); else if (fresh) show(); else if (moved || !quiet) draw(); stamp(); if (fresh) watch.renew();
    } catch (e) {
      if (!session && !(e instanceof Out)) return;
      if (e instanceof Out) return login(e.message || 'もう一度ログインしてください。');
      if (quiet) return stamp('更新できませんでした。次の更新でもう一度試します。');
      main.innerHTML = `<h1>管理サイト</h1><p class="err" role="alert">${esc(['PGRST202', '42P01', 'PGRST205', '42703'].includes(e.code) ? 'データベースの準備がまだです。collect.sqlを実行してください。' : e.message)}</p><div class="bar"><button id="again">もう一度読み込む</button><button id="out">ログアウト</button></div>`; $('#again').onclick = () => load(); $('#out').onclick = async () => { await leave(); login(); };
    }
  })().finally(() => { loading = null; });
}
const stamp = err => { const b = $('#bad'); if (b) { b.hidden = !err; b.textContent = err ?? ''; } const e = $('#at'); if (e) e.textContent = err ?? `${at.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} 更新(1分ごとに自動で更新)`; };
setInterval(() => { if (!document.hidden && session && all) load(true); }, EVERY);
document.addEventListener('visibilitychange', () => { if (!document.hidden && session && all && Date.now() - at > EVERY / 2) load(true); });
async function leave() { const s = session; watch.end(); session = null; all = null; visits = []; rows.clear(); renewed.clear(); put = []; reset = true; last = null; keep.set(null); brain.end(); try { indexedDB.deleteDatabase(KEPT); } catch { /* none */ } if (s) await ask('/auth/v1/logout', { method: 'POST', headers: { authorization: 'Bearer ' + s.a } }).catch(() => {}); }

const today = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), DAY = 864e5;
// ---------- where we are: the part of the address after # ----------
// (nothing) summary; #visits #power #style #fans #weak #people #rank #differ #duel #duel-P3-P7 #why #why-P3 #method; #P3 one person, #P3-style …; #hand-ID one hand, #hand-ID@all and #hand-ID@STEP its full review
const TABS = { top: '概要', people: '人', power: '人とAI', style: '打ち方', fans: '役', weak: '苦手', visits: '訪問', method: '統計の方法' };
const FOLK = { people: '成績表', rank: '順位', why: '勝因・敗因', differ: '違い', duel: '2人の比較' };
const MINE = { top: 'まとめ', power: 'AIとの差', style: '打ち方', fans: '役', weak: '苦手', hands: '対局' };
function here() {
  const h = decodeURIComponent(location.hash.slice(1)), p = /^(P\d+)(?:-([a-z]+))?$/.exec(h), g = /^hand-([\w-]{3,60})(?:@(\d+|all))?$/.exec(h);
  if (g) return { page: 'hand', who: '', id: g[1], open: g[2] };
  if (p && [...names.values()].includes(p[1])) return { page: MINE[p[2]] ? p[2] : 'top', who: p[1] };
  const w = /^why-(P\d+)$/.exec(h); if (w || h === 'why') return { page: 'why', who: '', a: w && ids.get(w[1]) || null };
  const d = /^duel-(P\d+)-(P\d+)$/.exec(h), id = n => ids.get(n);
  if (d || h === 'duel') { const l = people(part('').hs).map(p => p.id), a = d && id(d[1]) || l[0], b = d && id(d[2]) || l.find(x => x !== a); return { page: 'duel', who: '', a, b }; }
  return { page: TABS[h] || FOLK[h] ? h : 'top', who: '' };
}
const since = () => days ? Date.parse(today()) - 9 * 36e5 - (days - 1) * DAY : -Infinity;
/** Answers by period and person; those from before the last update stay on the screen until the new ones are ready. */
let done = new Map(), stale = new Map(), at0 = '', shown = '';
const key = w => days + '|' + (ids.get(w) ?? '');
let nick = new Map(), ids = new Map(), spans = new Map(), warm = true, done0 = false;
/** The hands of the chosen period, all or one person's; the same list as long as nothing changes. */
function part(who) { const k = key(who) + '|' + since(); if (!spans.has(k)) spans.set(k, { hs: all.filter(h => h.at >= since() && (!who || h.player === ids.get(who))), rest: who ? all.filter(h => h.at >= since() && h.player !== ids.get(who)) : [] }); return spans.get(k); }
/** What each page shows, in the order it is worked out; the page stands as soon as the first is there. Everything else waits until after that. */
const WANT = { top: ['strength', 'fans', 'style', 'vary', 'weak'], power: ['strength', 'ai', 'weak', 'places', 'links'], style: ['style'], fans: ['fans'], weak: ['weak'], people: ['strength', 'quick', 'sums', 'table'], rank: ['strength', 'ranks', 'chances'], differ: ['vary'], duel: ['strength'], why: ['strength', 'splits'] };
const MINES = { top: ['strength', 'peer', 'quick', 'fans', 'style', 'sums', 'table', 'weak', 'versus'], power: ['strength', 'peer', 'ai', 'weak', 'places'], style: ['style', 'versus'], fans: ['fans'], weak: ['weak'], hands: ['sums'] };
const wants = at => (at.who ? MINES : WANT)[at.page] ?? [];
/** Who is looked at on the page about one or two people: the best, unless somebody else was chosen. */
const picks = (at, R) => { if (at.page === 'duel') return at.a && at.b && at.a !== at.b ? [['duels', at.a + at.b]] : []; if (at.page !== 'why') return []; const a = at.a ?? standing(part('').hs)[0]?.id; return a ? [['whys', a]] : []; };
const full = (R, at) => !!R && wants(at).every(x => x in R) && picks(at, R).every(([m, id]) => R[m]?.has(id));
const spot = new Map(); let clicked = false, inside = false;
addEventListener('scroll', () => { spot.set(at0, scrollY); }, { passive: true });
main.addEventListener('click', e => { if (e.target.closest('#dowork')) watch.work(); if (e.target.closest('a[href^="#"]')) clicked = inside = true; });
addEventListener('hashchange', () => { if (!all) return; at0 = location.hash; const y = clicked && !here().open ? 0 : spot.get(at0) ?? 0; clicked = false; show(); scrollTo(0, y); });
function frame() {
  main.innerHTML = `<header><div class="head"><h1><a href="#">管理サイト</a></h1><div><select id="days" aria-label="期間">${[[0, '全期間'], [90, '直近90日'], [30, '直近30日'], [7, '直近7日']].map(([v, n]) => `<option value="${v}" ${v === days ? 'selected' : ''}>${n}</option>`).join('')}</select><button id="again">更新</button></div></div><p id="bad" class="err small" role="alert" hidden></p></header><nav id="nav"></nav><div id="body"></div><footer class="bar"><p id="new" class="small soft" role="status"></p><p id="at" class="small soft"></p><button id="out">ログアウト</button></footer>`;
  $('#out').onclick = async () => { await leave(); login(); }; $('#again').onclick = () => load();
  $('#days').onchange = e => { days = +e.target.value; show(); }; at0 = location.hash; shown = '';
  show();
}
/** Shows the page and asks the worker for what it still lacks. */
function show() {
  const at = here(), { page, who, id, open } = at, k = key(who); watch.show(open && all.find(h => h.id === id), open);
  if (!done.has(k)) done.set(k, {}); const R = done.get(k); draw(); if (full(R, at)) return;
  const pick = picks(at, R); if (!wants(at).length && !pick.length) return;
  brain.ask({ days, who: ids.get(who) ?? '', from: since(), want: wants(at), pick, a: pick[0]?.[0] === 'whys' ? pick[0][1] : at.a, b: at.b, then: warm ? who ? ['strength', 'peer', 'ai', 'sums', 'style', 'fans', 'places', 'table', 'weak', 'versus'] : ['ranks', 'chances', 'ai', 'sums', 'table', 'splits', 'style', 'fans', 'places', 'weak', 'links', 'vary'] : [] });
}
/** The worker: takes in hands and answers the page. */
const brain = (() => {
  let w = null, n = 0, got = null;
  const on = ({ data: d }) => {
    if (d.all) { got?.ok(d); return; } if (d.failed) { got?.no(new Error(d.failed)); return; } if (d.checked != null) { got?.tell?.(d.checked); return; }
    if (!all) return;
    if (d.name) {
      if (!done.has(d.key)) done.set(d.key, {}); const R = done.get(d.key), at = here(); if (d.id) { (R[d.name] ??= new Map()).set(d.id, d.v); } else R[d.name] = d.v;
      if (d.key !== key(at.who)) return;
      if (wants(at).includes(d.name) || d.id) soon();
    } else if (d.n !== n) return; else if (d.part != null) { const e = $('#wait'); if (e) e.textContent = `分析中… ${Math.round(d.part * 100)}%`; } else if (d.error) $('#body').innerHTML = `<p class="err">分析できませんでした: ${esc(d.error)}</p>`;
  };
  const up = () => { if (w) return w; w = new Worker(new URL('./brain.js?v=869e23b0', import.meta.url), { type: 'module' }); w.onmessage = on; w.onerror = e => { e.preventDefault?.(); w.terminate(); w = null; put = [...rows.values()]; reset = true; last = null; got?.no(new Error('分析を始められませんでした。ページを読み込み直してください。')); }; return w; };
  return { take: tell => new Promise((ok, no) => { got = { ok, no, tell }; up().postMessage({ put: put.map(better), reset }); put = []; reset = false; }).finally(() => { got = null; }), ask: q => up().postMessage({ ...q, n: ++n }), end() { w?.terminate(); w = null; got?.no(new Error('logout')); } };
})();
let later = 0; const soon = () => { later ||= setTimeout(() => { later = 0; if (!all) return; const at = here(); if (!stale.get(key(at.who)) || full(done.get(key(at.who)), at)) { stale.delete(key(at.who)); draw(); } }, 16); };
/** Everything a page may look at. */
function view() {
  const at = here(), k = key(at.who), R = done.get(k), old = stale.get(k), use = !full(R, at) && full(old, at) ? old : R ?? {};
  if (at.page === 'why') at.a = picks(at, use)[0]?.[1] ?? at.a;
  return { ...use, hs: part(at.who).hs, rest: part(at.who).rest, ...at, all, names, nick, rules, bad, stored: rows.size, todo: watch.todo(), working: watch.said(), old: watch.old(), failed: watch.err, days, today: today(), daily: span(), visits, TABS, FOLK, MINE, $ };
}
/** The pages are written with P1, P2 …, which also stand in the links; whatever text appears gets the name the player chose instead. It is set as text, never as HTML. */
const known = t => t.replace(/\bP\d+\b/g, p => nick.get(p) ?? p);
const said1 = new WeakSet();   // a row that only moves keeps its text
new MutationObserver(l => { if (nick.size) for (const m of l) for (const n of m.addedNodes) { const w = document.createTreeWalker(n, 4); for (let t = n.nodeType === 3 ? n : w.nextNode(); t; t = w.nextNode()) if (/\bP\d/.test(t.data) && !said1.has(t)) { said1.add(t); const s = known(t.data); if (s !== t.data) t.data = s; } } }).observe(main, { childList: true, subtree: true });
function draw() {
  if (!$('#body') || !all) return;
  const V = view(), name = location.hash + '|' + days, same = shown === name, open = same ? [...main.querySelectorAll('details')].map(d => d.open) : []; shown = name;
  $('#nav').innerHTML = sheets.nav(V); $('#body').innerHTML = (V.who ? pages['my_' + V.page] ?? pages[V.page] : pages[V.page])(V);
  document.title = known(sheets.title(V)) + ' - 管理サイト';
  if (same) main.querySelectorAll('details').forEach((d, i) => { if (i in open) d.open = open[i]; }); wire(V);
}
/** Every day of the span, also those without a visit. */
function span() {
  const v = new Map(visits.map(x => [x.day, x])), end = Date.parse(today()), from = days ? end - (days - 1) * DAY : visits.length ? Math.min(Date.parse(visits[0].day), end) : end, out = [];
  for (let t = from; t <= end; t += DAY) { const d = new Date(t).toISOString().slice(0, 10), x = v.get(d); out.push({ day: d, n: x?.devices ?? 0, fresh: Math.min(x?.fresh ?? 0, x?.devices ?? 0) }); }
  return out;
}
// What the slow part found is kept in this browser until signing out, so the page opens fast the next time.
const KEPT = 'owner-analysis', VERQ = new URL(import.meta.url).search;
const db = () => new Promise((ok, no) => { const q = indexedDB.open(KEPT, 1); q.onupgradeneeded = () => q.result.createObjectStore('rows'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
/** The hands stay in this browser until signing out, so that the next visit brings only what is new: the store's plan counts what it sends. */
async function pack() {
  if (session) try { const d = await db(); if (!session) return d.close(); const t = d.transaction('rows', 'readwrite'); t.objectStore('rows').put({ last, rows: [...rows.values()] }, 'hands'); await new Promise(r => { t.oncomplete = t.onerror = t.onabort = r; }); d.close(); } catch { /* only more to load */ }
}
async function packNew() {
  if (session) try { const d = await db(); if (!session) return d.close(); const t = d.transaction('rows', 'readwrite'); t.objectStore('rows').put([...renewed].filter(x => rows.has(x[0])), 'renewed'); await new Promise(r => { t.oncomplete = t.onerror = t.onabort = r; }); d.close(); } catch { /* worked out again */ }
}
async function unpack() {
  try { const d = await db(), q = d.transaction('rows').objectStore('rows').get('renewed'), v = await new Promise(r => { q.onsuccess = () => r(q.result); q.onerror = () => r(); }); d.close(); for (const [k, an] of v ?? []) if (an.v === AN_V) renewed.set(k, an); } catch { /* ditto */ }
  try { const d = await db(), q = d.transaction('rows').objectStore('rows').get('hands'), v = await new Promise(r => { q.onsuccess = () => r(q.result); q.onerror = () => r(); }); d.close(); if (v?.last) { for (const r of v.rows) { rows.set(r.player + r.id, r); put.push(r); } last = v.last; } } catch { /* ditto */ }
}
// The full review: the app's own screen in a frame (app.js, WATCH). Players send a review in short only, so kdens works the rest out here, once per hand.
const watch = (() => {
  const DB = 'owner-reviews'; let box = null, ready = false, now = null, job = null;
  const open = () => new Promise((ok, no) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('an'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const get = async id => { try { const d = await open(), q = d.transaction('an').objectStore('an').get(id), v = await new Promise(r => { q.onsuccess = () => r(q.result); q.onerror = () => r(); }); d.close(); return v; } catch { /* worked out again */ } };
  const keepFull = async (id, an) => { if (session) try { const d = await open(), t = d.transaction('an', 'readwrite'); t.objectStore('an').put(an, id); await new Promise(r => { t.oncomplete = t.onerror = t.onabort = r; }); d.close(); } catch { /* ditto */ } };
  const post = async () => {
    const me = now; if (!ready || !me) return; const { h, at } = me, an = await get(h.id) ?? brief(h.an); if (now !== me) return;
    box.contentWindow.postMessage({ show: { name: nick.get(names.get(h.player)) ?? names.get(h.player), at: at === 'all' ? null : +at, rec: plain(h, an) } }, location.origin);
  };
  const plain = ({ id, match, no, len, at, quan, seat, walls, moves, result }, an) => JSON.parse(JSON.stringify({ id, match, no, len, at, quan, seat, walls, moves, result, an }));
  const frame = () => { box = document.createElement('iframe'); box.title = '検討'; box.id = 'watch'; box.src = new URL('../index.html' + VERQ + '#watch', import.meta.url); document.body.append(box); };
  const open1 = h => !h.an, old1 = h => h.an && !(h.an.v >= AN_V), row = h => rows.get(h.from + h.id);
  // A review the player's device never finished goes to the store in the short form that device would have sent.
  const file = (h, an) => ask('/rest/v1/rpc/send', { method: 'POST', body: JSON.stringify({ player: h.from, hands: [parcel({ ...row(h).data, an }, nameOf(row(h).data.name))] }) });
  const given = new Set(); let halt = false;   // hands that could not be done are not tried again before the page is loaded anew
  const next = () => {
    if (!job || !ready || job.h) return; const e = $('#work'), h = job.h = job.l.shift();
    if (!h) { const lost = job.lost; job = null; packNew(); news(lost ? `推定値を新しくできなかった局が${lost}局あります。次に開いた時にもう一度試します。` : ''); load(true); return; }
    if (job.open && !open1(h)) { job.open = false; load(true); }   // those are all done; the older estimates go on
    if (e) e.textContent = said(); news(fresh());
    if (old1(h)) get(h.id).then(an => { if (job?.h === h) an?.v >= AN_V ? done1(h, an) : box.contentWindow.postMessage({ work: plain(h, an?.v >= 5 ? an : seed(h.an, h.seat)), quiet: true }, location.origin); });
    else box.contentWindow.postMessage({ work: plain(h) }, location.origin);
  };
  const news = t => { const e = $('#new'); if (e) e.textContent = t; }, fresh = () => job ? `推定値を新しくしています… 残り${job.l.filter(old1).length + (job.h && old1(job.h) ? 1 : 0)}局` : '';
  const said = () => job?.open ? `検討しています… 残り${job.l.filter(open1).length + (job.h && open1(job.h) ? 1 : 0)}局` : '';
  /** The new review counts at once in this browser; the figures follow when all are done, or when new hands arrive. */
  const done1 = (h, an) => { const r = row(h); if (r) { renewed.set(h.from + h.id, parcel({ ...r.data, an }).an); put.push(r); if (renewed.size % 20 === 0) packNew(); } job.h = null; job.bad = 0; next(); };
  const got = async m => {
    const h = job?.h?.id === m.id ? job.h : now?.h.id === m.id ? now.h : null; if (!h) return;
    try { if (m.fail) throw new Error(m.fail); if (!(m.an.v >= AN_V) && old1(h)) throw new Error('推定値を読み込めませんでした'); if (m.an.shadow.moves) keepFull(h.id, m.an); if (open1(h)) await file(h, m.an); } catch (x) {
      if (job?.h !== h) return;
      if (old1(h)) { given.add(h.id); job.h = null; job.lost = (job.lost ?? 0) + 1; job.bad = (job.bad ?? 0) + 1; if (job.bad > 2) { halt = true; job.lost += job.l.filter(old1).length; job.l = job.l.filter(open1); } return next(); }
      job = null; watch.err = `検討を中断しました: ${x.message}`; if (all) draw(); return;
    }
    if (job?.h === h) done1(h, m.an);
  };
  addEventListener('message', e => {
    const m = box && e.source === box.contentWindow && e.origin === location.origin && e.data?.kdens; if (!m) return;
    if (m.ready) { ready = true; post(); next(); } else if (m.an || m.fail) got(m); else if (m.close) inside ? history.back() : location.replace('#hand-' + now.h.id);
  });
  return {
    show(h, at) {
      document.body.classList.toggle('watching', !!h); if (!h) { now = null; return; }
      if (now?.h.id === h.id && now.at === at) return; now = { h, at };
      if (box) { box.focus(); return post(); }
      frame();
    },
    err: '', said, todo: () => all.filter(open1),
    /** Hands without a review first, then the older estimates. */
    work() { const l = all.filter(open1).sort((a, b) => b.at - a.at); if (job?.open || !l.length) return; watch.err = ''; job ??= { l: [] }; job.open = true; job.l.unshift(...l); draw(); if (box) next(); else frame(); },
    renew() { if (job || halt) return; const l = all.filter(h => old1(h) && !given.has(h.id)).sort((a, b) => b.at - a.at); if (!l.length) return; job = { l }; news(fresh()); if (box) next(); else frame(); },
    old: () => all.filter(old1).length,
    end() { box?.remove(); box = null; ready = false; now = null; job = null; document.body.classList.remove('watching'); try { indexedDB.deleteDatabase(DB); } catch { /* none */ } },
  };
})();
if (top !== self) main.textContent = 'このページは、ほかのサイトの中では開けません。';   // nobody can lay it under a page of their own
else session ? load() : login();
