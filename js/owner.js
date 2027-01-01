// The owner's page: signs in to the store and shows the report. What protects the data is the store itself (tools/collect.sql):
// it gives rows to the owner's sign-in only, so this page can be public without showing anything.
import { STORE, parcel } from './collect.js?v=602d2766';
import { Rules } from './engine.js?v=602d2766';
import { cache, brief } from './situ.js?v=602d2766';
import { clean, lucky, people, setRules, strength, style, fans, weak, links, versus, vary, ranks, pair, prepare, table, places, back, habit, week, DEEP } from './report.js?v=602d2766';
import { pages, sheets, wire } from './owner-pages.js?v=602d2766';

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
/** Brings what changed since the last time; everything when hands were taken back in between. */
async function pull(o, tell) {
  const N = 1000, get = async from => { let n = 0; for (let after = null; ; ) { const p = await read(`hands?select=player,id,changed,data&order=changed,player,id&limit=${N}` + (after ? `&or=(changed.gt."${after.changed}",and(changed.eq."${after.changed}",or(player.gt.${after.player},and(player.eq.${after.player},id.gt.${after.id}))))`.replaceAll('+', '%2B') : from ? `&changed=gte.${encodeURIComponent(from)}` : '')); for (const r of p) rows.set(r.player + r.id, r); tell?.(n += p.length); if (p.length < N) return; after = p.at(-1); } };
  // two minutes of overlap: a hand can be written a little after its time stamp
  if (last) await get(new Date(Date.parse(last) - 120000).toISOString());
  if (!last || rows.size !== o.hands) { rows.clear(); await get(); }
  last = o.changed; pack();
}
async function load(quiet = false) {
  if (loading) return loading;
  return loading = (async () => {
    try {
      if (!quiet && !all) busy('読み込み中…');
      const o = await overview(), fresh = !all || o.hands !== rows.size || o.changed !== last;
      if (fresh && !last) await unpack();
      if (fresh) await pull(o, all ? null : n => busy(`読み込み中… ${n}局`));
      const v = await read('visits?select=day,devices,fresh&order=day.desc&limit=1000').then(v => v.reverse()), moved = JSON.stringify(v) !== JSON.stringify(visits); visits = v;
      if (fresh) {
        if (!rules) { rules = await Rules.load(await (await fetch(new URL('../mcr.wasm', import.meta.url))).arrayBuffer()); setRules(rules); }
        const c = await clean(rules, [...rows.values()], all ? null : p => busy(`対局を確認中… ${Math.round(p * 100)}%`));
        if (!session) return;
        all = c.hs; bad = c.bad; // by who came first, so that a name (and a link to it) stays the same while hands come in
        names = new Map(); for (const h of all) if (!names.has(h.player)) names.set(h.player, 'P' + (names.size + 1));
        stale = done; done = new Map();
      }
      at = new Date();
      if (!$('#days')) frame(); else if (fresh) show(); else if (moved || !quiet) draw(); stamp();
    } catch (e) {
      if (e instanceof Out) return login(e.message || 'もう一度ログインしてください。');
      if (quiet) return stamp('更新できませんでした。次の更新でもう一度試します。');
      main.innerHTML = `<h1>管理サイト</h1><p class="err" role="alert">${esc(['PGRST202', '42P01', 'PGRST205', '42703'].includes(e.code) ? 'データベースの準備がまだです。collect.sqlを実行してください。' : e.message)}</p><div class="bar"><button id="again">もう一度読み込む</button><button id="out">ログアウト</button></div>`; $('#again').onclick = () => load(); $('#out').onclick = async () => { await leave(); login(); };
    }
  })().finally(() => { loading = null; });
}
const stamp = err => { const b = $('#bad'); if (b) { b.hidden = !err; b.textContent = err ?? ''; } const e = $('#at'); if (e) e.textContent = err ?? `${at.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} 更新(1分ごとに自動で更新)`; };
setInterval(() => { if (!document.hidden && session && all) load(true); }, EVERY);
document.addEventListener('visibilitychange', () => { if (!document.hidden && session && all && Date.now() - at > EVERY / 2) load(true); });
async function leave() { const s = session; watch.end(); session = null; all = null; visits = []; rows.clear(); last = null; keep.set(null); cache.clear(); known = null; try { indexedDB.deleteDatabase(KEPT); } catch { /* none */ } if (s) await ask('/auth/v1/logout', { method: 'POST', headers: { authorization: 'Bearer ' + s.a } }).catch(() => {}); }

const today = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), DAY = 864e5;
// ---------- where we are: the part of the address after # ----------
// (nothing) summary; #visits #power #style #fans #weak #people #rank #differ #duel #duel-P3-P7 #method; #P3 one person, #P3-style …; #hand-ID one hand, #hand-ID@all and #hand-ID@STEP its full review
const TABS = { top: '概要', people: '人', power: '強さ', style: '打ち方', fans: '役', weak: '苦手', visits: '訪問', method: '統計の方法' };
const FOLK = { people: '成績表', rank: '順位', differ: '違い', duel: '2人の比較' };
const MINE = { top: 'まとめ', power: '強さ', style: '打ち方', fans: '役', weak: '苦手', hands: '対局' };
function here() {
  const h = decodeURIComponent(location.hash.slice(1)), p = /^(P\d+)(?:-([a-z]+))?$/.exec(h), g = /^hand-([\w-]{3,60})(?:@(\d+|all))?$/.exec(h);
  if (g) return { page: 'hand', who: '', id: g[1], open: g[2] };
  if (p && [...names.values()].includes(p[1])) return { page: MINE[p[2]] ? p[2] : 'top', who: p[1] };
  const d = /^duel-(P\d+)-(P\d+)$/.exec(h), id = n => [...names].find(x => x[1] === n)?.[0];
  if (d || h === 'duel') { const l = people(all.filter(h => h.at >= since())).map(p => p.id), a = d && id(d[1]) || l[0], b = d && id(d[2]) || l.find(x => x !== a); return { page: 'duel', who: '', a, b }; }
  return { page: TABS[h] || FOLK[h] ? h : 'top', who: '' };
}
const since = () => days ? Date.parse(today()) - 9 * 36e5 - (days - 1) * DAY : -Infinity;
/** Answers by period and person; those from before the last update stay on the screen until the new ones are ready. */
let done = new Map(), stale = new Map(), at0 = '', shown = '';
const key = w => days + '|' + w;
const spot = new Map(); let clicked = false, inside = false;
addEventListener('scroll', () => { spot.set(at0, scrollY); }, { passive: true });
main.addEventListener('click', e => { if (e.target.closest('#dowork')) watch.work(); if (e.target.closest('a[href^="#"]')) clicked = inside = true; });
addEventListener('hashchange', () => { if (!all) return; at0 = location.hash; const y = clicked && !here().open ? 0 : spot.get(at0) ?? 0; clicked = false; show(); scrollTo(0, y); });
function frame() {
  main.innerHTML = `<header><div class="head"><h1><a href="#">管理サイト</a></h1><div><select id="days" aria-label="期間">${[[0, '全期間'], [90, '直近90日'], [30, '直近30日'], [7, '直近7日']].map(([v, n]) => `<option value="${v}" ${v === days ? 'selected' : ''}>${n}</option>`).join('')}</select><button id="again">更新</button></div></div><p id="bad" class="err small" role="alert" hidden></p></header><nav id="nav"></nav><div id="body"></div><footer class="bar"><p id="at" class="small soft"></p><button id="out">ログアウト</button></footer>`;
  $('#out').onclick = async () => { await leave(); login(); }; $('#again').onclick = () => load();
  $('#days').onchange = e => { days = +e.target.value; show(); }; at0 = location.hash; shown = '';
  show();
}
/** Works out what the page needs, showing each part as soon as it is there. */
async function show() {
  const me = ++run, { who, page, id, open } = here(), k = key(who); draw(); watch.show(open && all.find(h => h.id === id), open);
  const two = async R => { const { a, b } = here(), n = a + b; R.duels ??= new Map(); if (page !== 'duel' || !a || !b || a === b || R.duels.has(n)) return; await new Promise(r => setTimeout(r, 15)); if (me !== run) throw 0; R.duels.set(n, pair(rules, R.hs, R.strength.sk, a, b)); };
  if (done.get(k)?.done) return two(done.get(k)).then(() => { if (me === run && page === 'duel') draw(); }).catch(e => { if (e) throw e; });
  if (page === 'hand' || page === 'method') return;
  const R = { who, hs: all.filter(h => h.at >= since() && (!who || names.get(h.player) === who)) }, hs = R.hs, stop = () => { if (me !== run) throw 0; };
  const go = async (k, f) => { await new Promise(r => setTimeout(r, 15)); stop(); R[k] = await f(); stop(); if (!stale.get(key(who))?.done) draw(); };
  done.set(k, R); draw();
  try {
    await go('strength', () => strength(hs));
    if (who) await go('rest', () => { const l = all.filter(h => h.at >= since()), S = strength(l), x = S.sk?.list.find(x => names.get(x.id) === who); R.peer = { S, x }; return l.filter(h => names.get(h.player) !== who); });
    await go('style', async () => { await prepare(rules, hs, stop); return style(rules, hs); });
    await go('fans', () => fans(hs));
    await recall();
    await go('weak', () => weak(rules, hs, p => { stop(); const e = $('#wait'); if (e) e.textContent = `分析中… ${Math.round(p * 100)}%`; }));
    if (who) await go('versus', async () => { await prepare(rules, R.rest, stop); return versus(rules, hs, R.rest); });
    else { await go('ranks', () => R.strength.sk ? ranks(R.strength.sk) : null); await go('vary', () => vary(rules, hs, lucky(hs).score, stop)); }
    await go('links', () => links(hs)); remember();
    await go('table', () => table(rules, hs, R.strength.sk)); await go('places', () => places(hs)); await two(R); R.done = true; stale.delete(k); draw();
  } catch (e) { if (e) { console.error(e); if (me === run) $('#body').innerHTML = `<p class="err">分析できませんでした: ${esc(e.message)}</p>`; } else if (!R.done && done.get(k) === R) done.delete(k); }
}
/** Everything a page may look at. */
function view() {
  const at = here(), R = done.get(key(at.who)), old = stale.get(key(at.who));
  return { ...(R?.done || !old?.done ? R ?? {} : old), ...at, all, names, rules, bad, stored: rows.size, todo: watch.todo(), working: watch.said(), failed: watch.err, days, today: today(), daily: span(), visits, TABS, FOLK, MINE, $ };
}
function draw() {
  if (!$('#body') || !all) return;
  const V = view(), name = location.hash + '|' + days, same = shown === name, open = same ? [...main.querySelectorAll('details')].map(d => d.open) : []; shown = name;
  $('#nav').innerHTML = sheets.nav(V); $('#body').innerHTML = (V.who ? pages['my_' + V.page] ?? pages[V.page] : pages[V.page])(V);
  document.title = sheets.title(V) + ' - 管理サイト';
  if (same) main.querySelectorAll('details').forEach((d, i) => { if (i in open) d.open = open[i]; }); wire(V);
}
/** Every day of the span, also those without a visit. */
function span() {
  const v = new Map(visits.map(x => [x.day, x])), end = Date.parse(today()), from = days ? end - (days - 1) * DAY : visits.length ? Math.min(Date.parse(visits[0].day), end) : end, out = [];
  for (let t = from; t <= end; t += DAY) { const d = new Date(t).toISOString().slice(0, 10), x = v.get(d); out.push({ day: d, n: x?.devices ?? 0, fresh: Math.min(x?.fresh ?? 0, x?.devices ?? 0) }); }
  return out;
}
// What the slow part found is kept in this browser until signing out, so the page opens fast the next time.
const KEPT = 'owner-analysis', VERQ = new URL(import.meta.url).search, VER = VERQ || 'dev'; let known = null;
const db = () => new Promise((ok, no) => { const q = indexedDB.open(KEPT, 1); q.onupgradeneeded = () => q.result.createObjectStore('rows'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
/** The hands stay in this browser until signing out, so that the next visit brings only what is new: the store's plan counts what it sends. */
async function pack() {
  if (session) try { const d = await db(); if (!session) return d.close(); const t = d.transaction('rows', 'readwrite'); t.objectStore('rows').put({ last, rows: [...rows.values()] }, 'hands'); await new Promise(r => { t.oncomplete = t.onerror = t.onabort = r; }); d.close(); } catch { /* only more to load */ }
}
async function unpack() {
  try { const d = await db(), q = d.transaction('rows').objectStore('rows').get('hands'), v = await new Promise(r => { q.onsuccess = () => r(q.result); q.onerror = () => r(); }); d.close(); if (v?.last) { for (const r of v.rows) rows.set(r.player + r.id, r); last = v.last; } } catch { /* ditto */ }
}
async function recall() {
  if (known) return; known = new Set();
  try { const d = await db(), q = d.transaction('rows').objectStore('rows').get('all'); const v = await new Promise(r => { q.onsuccess = () => r(q.result); q.onerror = () => r(null); }); d.close(); if (v?.ver === VER) for (const [k, x] of v.rows) { if (!cache.has(k)) cache.set(k, x); known.add(k); } } catch { /* only slower */ }
}
async function remember() {
  if (!session || !known || [...cache.keys()].every(k => known.has(k))) return; known = new Set(cache.keys());
  try { const d = await db(); if (!session) return d.close(); const t = d.transaction('rows', 'readwrite'); t.objectStore('rows').put({ ver: VER, rows: [...cache] }, 'all'); await new Promise(r => { t.oncomplete = t.onerror = t.onabort = r; }); d.close(); } catch { /* only slower */ }
}
// The full review: the app's own screen in a frame (app.js, WATCH). Players send a review in short only, so kdens works the rest out here, once per hand.
const watch = (() => {
  const DB = 'owner-reviews'; let box = null, ready = false, now = null, job = null;
  const open = () => new Promise((ok, no) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('an'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const get = async id => { try { const d = await open(), q = d.transaction('an').objectStore('an').get(id), v = await new Promise(r => { q.onsuccess = () => r(q.result); q.onerror = () => r(); }); d.close(); return v; } catch { /* worked out again */ } };
  const put = async (id, an) => { if (session) try { const d = await open(), t = d.transaction('an', 'readwrite'); t.objectStore('an').put(an, id); await new Promise(r => { t.oncomplete = t.onerror = t.onabort = r; }); d.close(); } catch { /* ditto */ } };
  const post = async () => {
    const me = now; if (!ready || !me) return; const { h, at } = me, an = await get(h.id) ?? brief(h.an); if (now !== me) return;
    box.contentWindow.postMessage({ show: { name: names.get(h.player), at: at === 'all' ? null : +at, rec: plain(h, an) } }, location.origin);
  };
  const plain = ({ id, match, no, len, at, quan, seat, walls, moves, result }, an) => JSON.parse(JSON.stringify({ id, match, no, len, at, quan, seat, walls, moves, result, an }));
  const frame = () => { box = document.createElement('iframe'); box.title = '検討'; box.id = 'watch'; box.src = new URL('../index.html' + VERQ + '#watch', import.meta.url); document.body.append(box); };
  const open1 = h => !rows.get(h.player + h.id)?.data.an;
  // A review the player's device never finished goes to the store in the short form that device would have sent.
  const file = (h, an) => ask('/rest/v1/rpc/send', { method: 'POST', body: JSON.stringify({ player: h.player, hands: [parcel({ ...rows.get(h.player + h.id).data, an })] }) });
  const next = () => {
    if (!job || !ready) return; const e = $('#work'); job.h = job.l[job.i];
    if (!job.h) { job = null; load(true); return; }
    if (e) e.textContent = said(); box.contentWindow.postMessage({ work: plain(job.h) }, location.origin);
  };
  const said = () => job ? `検討しています… ${job.i + 1} / ${job.l.length}局` : '';
  const got = async m => {
    const h = job?.h?.id === m.id ? job.h : now?.h.id === m.id ? now.h : null; if (!h) return;
    try { if (m.fail) throw new Error(m.fail); put(h.id, m.an); if (open1(h)) await file(h, m.an); } catch (x) { if (job?.h === h) { job = null; watch.err = `検討を中断しました: ${x.message}`; if (all) draw(); } return; }
    if (job?.h === h) { job.i++; next(); }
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
    work() { const l = all.filter(open1).sort((a, b) => b.at - a.at); if (job || !l.length) return; watch.err = ''; job = { l, i: 0 }; draw(); if (box) next(); else frame(); },
    end() { box?.remove(); box = null; ready = false; now = null; job = null; document.body.classList.remove('watching'); try { indexedDB.deleteDatabase(DB); } catch { /* none */ } },
  };
})();
if (top !== self) main.textContent = 'このページは、ほかのサイトの中では開けません。';   // nobody can lay it under a page of their own
else session ? load() : login();
