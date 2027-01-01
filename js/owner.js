// The owner's page: signs in to the store and shows the report. What protects the data is the store itself (tools/collect.sql):
// it gives rows to the owner's sign-in only, so this page can be public without showing anything.
import { STORE } from './collect.js?v=0a642f49';
import { Rules } from './engine.js?v=0a642f49';
import { spots, cache } from './situ.js?v=0a642f49';
import { clean, people, setRules, strength, style, fans, weak, links, prepare, table, places, returns, week, DEEP } from './report.js?v=0a642f49';
import { FAN_JP, WIND } from './tiles.js?v=0a642f49';

const main = document.getElementById('main'), KEY = 'owner-session', $ = s => main.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const keep = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }, set(v) { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch { /* private mode: signed in until the page closes */ } } };
let session = keep.get(), all = null, visits = [], bad = 0, names = null, days = 0, who = '', run = 0, rules = null;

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
  all = null; res = {};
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
  last = o.changed;
}
async function load(quiet = false) {
  if (loading) return loading;
  return loading = (async () => {
    try {
      if (!quiet) busy('読み込み中…');
      const o = await overview(), fresh = !all || o.hands !== rows.size || o.changed !== last;
      if (fresh) await pull(o, quiet ? null : n => busy(`読み込み中… ${n}局`));
      const v = await read('visits?select=day,devices,fresh&order=day.desc&limit=1000').then(v => v.reverse()), moved = JSON.stringify(v) !== JSON.stringify(visits); visits = v;
      if (fresh) {
        if (!rules) { rules = await Rules.load(await (await fetch(new URL('../mcr.wasm', import.meta.url))).arrayBuffer()); setRules(rules); }
        const c = await clean(rules, [...rows.values()], quiet ? null : p => busy(`対局を確認中… ${Math.round(p * 100)}%`));
        if (!session) return;
        all = c.hs; bad = c.bad; names = new Map(people(all).map(p => [p.id, p.name])); if (who && ![...names.values()].includes(who)) who = '';
      }
      at = new Date();
      if (!$('#days')) frame(); else if (!quiet || fresh) frame(); else if (moved) { res.visits = null; draw(); } stamp();
    } catch (e) {
      if (e instanceof Out) return login(e.message || 'もう一度ログインしてください。');
      if (quiet) return stamp('更新できませんでした。次の更新でもう一度試します。');
      main.innerHTML = `<h1>管理サイト</h1><p class="err" role="alert">${esc(['PGRST202', '42P01', 'PGRST205', '42703'].includes(e.code) ? 'データベースの準備がまだです。collect.sqlを実行してください。' : e.message)}</p><div class="bar"><button id="again">もう一度読み込む</button><button id="out">ログアウト</button></div>`; $('#again').onclick = () => load(); $('#out').onclick = async () => { await leave(); login(); };
    }
  })().finally(() => { loading = null; });
}
const stamp = err => { const e = $('#at'); if (e) e.textContent = err ?? `${at.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} 更新(1分ごとに自動で更新)`; };
setInterval(() => { if (!document.hidden && session && all) load(true); }, EVERY);
document.addEventListener('visibilitychange', () => { if (!document.hidden && session && all && Date.now() - at > EVERY / 2) load(true); });
async function leave() { const s = session; session = null; all = null; visits = []; rows.clear(); last = null; keep.set(null); cache.clear(); known = null; try { indexedDB.deleteDatabase(KEPT); } catch { /* none */ } if (s) await ask('/auth/v1/logout', { method: 'POST', headers: { authorization: 'Bearer ' + s.a } }).catch(() => {}); }

const today = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), DAY = 864e5;
const TABS = [['top', '概要'], ['visits', '訪問'], ['power', '強さ'], ['style', '打ち方'], ['fans', '役'], ['weak', '苦手と癖'], ['people', '人ごと']];
let tab = 'top', res = {}, old = {};
/** Another choice: the old answers would be misleading meanwhile. */
const fresh = () => { res = {}; old = {}; show(); };
function frame() {
  const l = people(all), y = scrollY;
  main.innerHTML = `<header><div class="head"><h1>管理サイト</h1><button id="out">ログアウト</button></div><p id="at" class="small soft"></p>
    <div class="bar"><select id="days" aria-label="期間">${[[0, '全期間'], [90, '直近90日'], [30, '直近30日'], [7, '直近7日']].map(([v, n]) => `<option value="${v}" ${v === days ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <select id="who" aria-label="人"><option value="">全員</option>${l.map(p => `<option value="${names.get(p.id)}" ${names.get(p.id) === who ? 'selected' : ''}>${names.get(p.id)}(${p.l.length}局)</option>`).join('')}</select><button id="again">今すぐ更新</button></div></header>
    <nav class="tabs" aria-label="分析の種類">${TABS.map(([v, n]) => `<button data-tab="${v}">${n}</button>`).join('')}</nav><div id="body"></div>`;
  $('#out').onclick = async () => { await leave(); login(); }; $('#again').onclick = () => load();
  $('#days').onchange = e => { days = +e.target.value; fresh(); }; $('#who').onchange = e => { who = e.target.value; fresh(); };
  old = res.done ? res : old; res = {}; show(); scrollTo(0, y);
}
main.addEventListener('click', e => {
  const t = e.target.closest('[data-tab]'), p = e.target.closest('[data-who]'), c = e.target.closest('[data-csv]');
  if (t) { tab = t.dataset.tab; draw(); scrollTo(0, Math.min(scrollY, $('.tabs').offsetTop)); }
  if (p) { who = p.dataset.who; tab = 'top'; frame(); fresh(); scrollTo(0, 0); }
  if (c) csv();
});
/** Every day of the span, also those without a visit. */
function span() {
  const v = new Map(visits.map(x => [x.day, x])), end = Date.parse(today()), from = days ? end - (days - 1) * DAY : visits.length ? Math.min(Date.parse(visits[0].day), end) : end, out = [];
  for (let t = from; t <= end; t += DAY) { const d = new Date(t).toISOString().slice(0, 10), x = v.get(d); out.push({ day: d, n: x?.devices ?? 0, fresh: Math.min(x?.fresh ?? 0, x?.devices ?? 0) }); }
  return out;
}
// ---------- pieces ----------
const sg = (x, d = 1) => x == null ? '–' : (+x.toFixed(d) > 0 ? '+' : '') + (+x.toFixed(d) === 0 ? (0).toFixed(d) : x.toFixed(d)).replace('-', '−'), pc = (x, d = 1) => x == null ? '–' : (x * 100).toFixed(d) + '%', num = x => x.toLocaleString('ja-JP');
const LEVEL = { sure: ['はっきり', '偶然ではまず起きない差です(全部の項目を同時に比べても5%未満)'], hint: ['かもしれない', '1項目だけなら珍しい差ですが、たくさん比べているので偶然かもしれません'], open: ['差は不明', '偶然で説明できる範囲です'], few: ['データ不足', '判定に必要な回数がありません'] };
const badge = l => `<span class="tag ${l}" title="${LEVEL[l][1]}">${LEVEL[l][0]}</span>`;
const sec = (title, lead, body, more = '') => `<section><h2>${title}</h2>${lead ? `<p class="lead">${lead}</p>` : ''}${body}${more ? `<details><summary>くわしい表と見方</summary>${more}</details>` : ''}</section>`;
const grid = (head, rows) => `<div class="scroll" tabindex="0"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const KEY2 = '<div class="key"><span><i class="new"></i>プレイヤー</span><span><i class="back"></i>kdens</span></div>';
const note = '<p class="small soft">点は推定値、帯は95%の範囲(本当の値がありそうな幅)です。帯が中央の線にかかっていれば、差があるとは言えません。</p>';
/** Estimates with their range around a middle line. rows: {name, sub, est, lo, hi, text, level, who} */
function forest(rows, d = 1, u = '') {
  const v = rows.flatMap(r => r.est == null ? [] : [Math.abs(r.est), ...(r.lo == null ? [] : [Math.abs(r.lo), Math.abs(r.hi)])]).sort((a, b) => a - b), m = Math.max(1e-9, Math.min(v.at(-1) ?? 1, (v[Math.floor(v.length * 0.8)] ?? 1) * 1.6)) * 1.06, at = x => Math.max(0, Math.min(100, 50 + x / m * 50)).toFixed(2) + '%', wd = (a, b) => Math.max(0, parseFloat(at(b)) - parseFloat(at(a))).toFixed(2) + '%';
  return `<div class="rows"><div class="row axis" aria-hidden="true"><span class="n"></span><div class="ax"><span>${sg(-m, d)}${u}</span><span>0</span><span>${sg(m, d)}${u}</span></div></div>${rows.map(r => `<div class="row"><span class="n">${r.who ? `<button class="link" data-who="${r.who}">${r.name}</button>` : r.name}${r.sub ? `<small>${r.sub}</small>` : ''}</span><svg aria-hidden="true"><line class="zero" x1="50%" x2="50%" y1="0" y2="100%"/>${r.est == null ? '' : `${r.lo == null ? '' : `<rect class="ci" x="${at(r.lo)}" y="8" width="${wd(r.lo, r.hi)}" height="4" rx="2"/>`}<circle class="dot" cx="${at(r.est)}" cy="10" r="5"/>`}</svg><span class="v">${r.text ?? sg(r.est, d) + u}${r.lo == null ? '' : `<small>${sg(r.lo, d)}〜${sg(r.hi, d)}</small>`}</span>${r.level ? badge(r.level) : ''}</div>`).join('')}</div>`;
}
/** Two bars per row, players above kdens. rows: {name, sub, a, b, ta, tb, level} with shares */
function bars(rows) {
  const m = Math.max(1e-9, ...rows.flatMap(r => [r.a ?? 0, r.b ?? 0])), w = x => ((x ?? 0) / m * 100).toFixed(2) + '%';
  return KEY2 + `<div class="rows">${rows.map(r => `<div class="row"><span class="n">${r.name}${r.sub ? `<small>${r.sub}</small>` : ''}</span><svg aria-hidden="true"><rect class="fnew" y="1" width="${w(r.a)}" height="8" rx="2"/><rect class="fback" y="11" width="${w(r.b)}" height="8" rx="2"/></svg><span class="v">${r.ta}<small>kdens ${r.tb}</small></span>${r.level ? badge(r.level) : ''}</div>`).join('')}</div>`;
}
const draws = [];   // charts that need the real width: [id, draw]
const fig = (id, label, f) => { draws.push([id, f]); return `<svg class="fig" id="${id}" role="img" aria-label="${label}"></svg><p class="tip" id="${id}-tip"></p>`; };
const ticks = top => { const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 1e4, 1e5].find(s => top / s <= 4) ?? top; return [step, Math.ceil(top / step - 1e-9) * step]; };
/** Columns over days: d = [{day, n, fresh}] (two parts) or without fresh (one). */
function columns(el, d, say) {
  const W = el.clientWidth, H = 190, l = 34, b = 22, t = 8, [step, hi] = ticks(Math.max(4, ...d.map(x => x.n))), y = v => t + (H - t - b) * (1 - v / hi), w = (W - l) / d.length, bw = Math.max(1, Math.min(24, w - 2)), x = i => l + w * i + (w - bw) / 2;
  let s = ''; for (let v = 0; v <= hi; v += step) s += `<path class="grid" d="M${l} ${y(v)}H${W}"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const gap = Math.ceil(d.length / Math.max(2, Math.floor((W - l) / 64)));
  d.forEach((q, i) => { const old = q.n - q.fresh, h1 = y(0) - y(old), h2 = y(0) - y(q.fresh); if (old) s += `<rect class="fback" x="${x(i)}" y="${y(old)}" width="${bw}" height="${h1}"/>`; if (q.fresh) s += `<rect class="fnew" x="${x(i)}" y="${y(q.n)}" width="${bw}" height="${Math.max(1, h2 - (old && h2 > 4 ? 2 : 0))}"/>`; if ((d.length - 1 - i) % gap === 0) s += `<text x="${Math.min(W - 16, Math.max(l + 14, x(i) + bw / 2))}" y="${H - 5}" text-anchor="middle">${+q.day.slice(5, 7)}/${+q.day.slice(8)}</text>`; });
  el.innerHTML = s + `<rect class="hit" x="${l}" y="0" width="${W - l}" height="${H}"/>`;
  const tip = i => { $('#' + el.id + '-tip').textContent = say(d[i]); };
  el.onpointermove = el.onpointerdown = e => tip(Math.max(0, Math.min(d.length - 1, Math.floor((e.clientX - el.getBoundingClientRect().left - l) / w)))); tip(d.length - 1);
}
/** Two lines over turns: players and kdens, in %. */
function lines(el, a, b) {
  const W = el.clientWidth, H = 190, l = 40, b0 = 22, t = 10, n = a.length - 1, [step, hi] = ticks(Math.max(...a, ...b, 1)), x = i => l + (W - l - 8) * (i - 1) / (n - 1), y = v => t + (H - t - b0) * (1 - v / hi), path = (v, c) => `<path class="${c}" d="${v.slice(1).map((q, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(q).toFixed(1)}`).join('')}"/><circle class="${c}d" cx="${x(n)}" cy="${y(v[n])}" r="4"/>`;
  let s = ''; for (let v = 0; v <= hi + 1e-9; v += step) s += `<path class="grid" d="M${l} ${y(v)}H${W}"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`;
  for (const i of [1, 5, 10, 15, 20]) s += `<text x="${x(i)}" y="${H - 5}" text-anchor="middle">${i}</text>`;
  el.innerHTML = s + path(b, 'lback') + path(a, 'lnew') + `<line class="cross" y1="${t}" y2="${H - b0}"/><rect class="hit" width="${W}" height="${H}"/>`;
  const tip = i => { const c = el.querySelector('.cross'); c.setAttribute('x1', x(i)); c.setAttribute('x2', x(i)); $('#' + el.id + '-tip').textContent = `${i}巡目まで: プレイヤー ${a[i].toFixed(1)}%、kdens ${b[i].toFixed(1)}%`; };
  el.onpointermove = el.onpointerdown = e => tip(Math.max(1, Math.min(n, Math.round(1 + (e.clientX - el.getBoundingClientRect().left - l) / (W - l - 8) * (n - 1))))); tip(Math.min(n, 10));
}
/** When people play: weekday by three hours, Japanese time. */
function heat(hs) {
  const c = Array.from({ length: 7 }, () => new Array(8).fill(0)); for (const h of hs) { const d = new Date(h.at + 9 * 36e5); c[(d.getUTCDay() + 6) % 7][d.getUTCHours() / 3 | 0]++; }
  const m = Math.max(1, ...c.flat()); return `<div class="scroll"><table class="heat"><thead><tr><th></th>${[0, 3, 6, 9, 12, 15, 18, 21].map(h => `<th>${h}時</th>`).join('')}</tr></thead><tbody>${c.map((r, i) => `<tr><th>${'月火水木金土日'[i]}</th>${r.map(v => `<td class="h${v ? 1 + Math.min(4, Math.floor(v / m * 4.999)) : 0}">${v || ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

// ---------- what is computed, and the pages ----------
const since = () => days ? Date.parse(today()) - 9 * 36e5 - (days - 1) * DAY : -Infinity;
const chosen = () => all.filter(h => h.at >= since() && (!who || names.get(h.player) === who));
async function show() {
  const me = ++run, mine = res, hs = chosen(), nap = () => new Promise(r => setTimeout(r, 15)), go = async (k, f) => { await nap(); if (me !== run) throw 0; mine[k] = await f(); if (me !== run) throw 0; if (!old.done) draw(); };
  mine.hs = hs; draw();
  try {
    await go('strength', () => strength(hs)); await go('style', async () => { await prepare(rules, hs, () => { if (me !== run) throw 0; }); return style(rules, hs); }); await go('fans', () => fans(hs));
    await recall();
    await go('weak', () => weak(rules, hs, p => { if (me !== run) throw 0; mine.part = p; const e = $('#wait'); if (e) e.textContent = `分析中… ${Math.round(p * 100)}%`; }));
    await go('links', () => links(hs)); remember();
    await go('table', () => table(rules, hs, mine.strength.sk)); await go('places', () => places(hs)); mine.done = true; old = {}; draw();
  } catch (e) { if (e) { console.error(e); const b = $('#body'); if (b && me === run) b.innerHTML = `<p class="err">分析できませんでした: ${esc(e.message)}</p>`; } }
}
// What the slow part found is kept in this browser until signing out, so the page opens fast the next time.
const KEPT = 'owner-analysis', VER = new URL(import.meta.url).search || 'dev'; let known = null;
const db = () => new Promise((ok, no) => { const q = indexedDB.open(KEPT, 1); q.onupgradeneeded = () => q.result.createObjectStore('rows'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
async function recall() {
  if (known) return; known = new Set();
  try { const d = await db(), q = d.transaction('rows').objectStore('rows').get('all'); const v = await new Promise(r => { q.onsuccess = () => r(q.result); q.onerror = () => r(null); }); d.close(); if (v?.ver === VER) for (const [k, x] of v.rows) { if (!cache.has(k)) cache.set(k, x); known.add(k); } } catch { /* only slower */ }
}
async function remember() {
  if (!session || !known || [...cache.keys()].every(k => known.has(k))) return; known = new Set(cache.keys());
  try { const d = await db(), t = d.transaction('rows', 'readwrite'); t.objectStore('rows').put({ ver: VER, rows: [...cache] }, 'all'); await new Promise(r => { t.oncomplete = t.onerror = t.onabort = r; }); d.close(); } catch { /* only slower */ }
}
const WAIT = '<p class="soft" id="wait" role="status">分析中…</p>';
function draw() {
  const R = old.done ? { ...old, visits: null } : res; if (!$('#body') || !R.hs) return;
  for (const b of main.querySelectorAll('.tabs button')) b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  const open = [...main.querySelectorAll('details')].map(d => d.open); draws.length = 0;
  $('#body').innerHTML = PAGES[tab](R); if (draw.tab === tab) main.querySelectorAll('details').forEach((d, i) => { d.open = !!open[i]; }); draw.tab = tab;
  const go = () => { for (const [id, f] of draws) { const e = $('#' + id); if (e?.clientWidth) f(e); } }; go(); draw.ro?.disconnect(); let w = innerWidth; draw.ro = new ResizeObserver(() => { if (innerWidth !== w) { w = innerWidth; go(); } }); draw.ro.observe(main);
}
const whom = U => U.many ? 'プレイヤー全体' : who ? who : `この${U.k}人`;
const few = U => U.many || who ? '' : `<p class="warn">まだ${U.k}人分${U.k >= 10 ? 'で、少数の人に偏っている' : ''}なので、「この人たち」についての結果です。プレイヤー一般の傾向と言うには、10人以上が偏りなく打つ必要があります。</p>`;
const empty = '<p class="soft">この期間の対局データは、まだありません。</p>';
function power(S) {   // the one sentence on strength
  const h = S.head; if (!h) return S.n < 20 ? `強さの判定には20局以上必要です(いま${S.n}局)。` : '強さはまだ判定できません。';
  const w = h.kind === 'people' ? '平均的なプレイヤー' : who || `この${S.U.k}人の対局`, r = `(95%の範囲 ${sg(h.lo)}〜${sg(h.hi)}点)`;
  return h.hi < 0 ? `${w}は、kdensより<b>1局あたり${Math.abs(h.mean).toFixed(1)}点弱い</b>と言えます${r}。` : h.lo > 0 ? `${w}は、kdensより<b>1局あたり${h.mean.toFixed(1)}点強い</b>と言えます${r}。` : `${w}とkdensの<b>どちらが強いかは、まだ分かりません</b>。推定は1局あたり${sg(h.mean)}点${r}です。`;
}
const says = x => `<b>${x.name}</b>は${x.kind === 'r' ? pc(x.me) : x.me.toFixed(x.d)}で、kdens(${x.kind === 'r' ? pc(x.ai) : x.ai.toFixed(x.d)})より${x.diff > 0 ? '高い' : '低い'}${x.good ? `(${(x.diff > 0) === (x.good > 0) ? '良い点' : '直したい点'})` : ''}`;
function weekText() {
  const v = new Map(visits.map(x => [x.day, x.devices])), end = Date.parse(today()), from = visits.length ? Date.parse(visits[0].day) : end, d = []; for (let t = from; t < end; t += DAY) d.push(v.get(new Date(t).toISOString().slice(0, 10)) ?? 0);
  const w = week(d); if (!w) return `訪問が増えているかの判定には、丸14日分の記録が必要です(いま${d.length}日分)。`;
  if (!w.ratio) return `直近7日は${w.a}台、その前の7日は${w.b}台です。増減を判定するには、どちらも10台以上必要です。`;
  const p = x => sg((x - 1) * 100, 0) + '%'; return `直近7日の訪問は${w.a}台で、その前の7日(${w.b}台)から${p(w.ratio)}です。${w.p < 0.05 ? `<b>${w.ratio > 1 ? '増えている' : '減っている'}と言えます</b>` : '日ごとのばらつきの範囲で、増減があるとは言えません'}(95%の範囲 ${p(w.lo)}〜${p(w.hi)})。`;
}
const tile = (k, v, s = '') => `<div><dt>${k}</dt><dd>${v}<small>${s}</small></dd></div>`;
const PAGES = {
  top(R) {
    const d = span(), now = d.at(-1), hs = R.hs, tot = d.reduce((t, x) => t + x.n, 0), S = R.strength, st = R.style, f = R.fans, w = R.weak, item = (t, name, body) => `<li><button class="link" data-tab="${t}">${name}</button><div>${body}</div></li>`, list = (l, none) => l.length ? `<ul>${l.map(x => `<li>${x}</li>`).join('')}</ul>` : none;
    return `<dl class="tiles">${tile('今日の訪問', num(now.n) + '台', `うち初めて${now.fresh}台`)}${tile('訪問', num(tot) + '台', `延べ、1日平均${(tot / d.length).toFixed(1)}台`)}${tile('打った人', num(new Set(hs.map(h => h.player)).size) + '人', '同意した人だけ')}${tile('集まった対局', num(hs.length) + '局', `検討済み${num(hs.filter(h => h.an).length)}局`)}</dl>
    <section><h2>いま言えること</h2><ul class="says">${item('visits', '訪問', weekText())}
      ${item('power', '強さ', S ? power(S) : WAIT)}
      ${item('style', '打ち方', st ? list(st.list.filter(x => x.level === 'sure').slice(0, 4).map(says), 'kdensとはっきり違う点は、まだありません。') : WAIT)}
      ${item('fans', '役', f ? list(f.list.filter(x => x.level === 'sure').slice(0, 4).map(x => `<b>${x.name}</b>が付く和了が${x.me > x.ai ? '多い' : '少ない'}(${pc(x.me)}、kdens ${pc(x.ai)})`), 'kdensとはっきり違う役は、まだありません。') : WAIT)}
      ${item('weak', '苦手と癖', w ? list([...w.habits.filter(x => x.level === 'sure').map(x => `<b>${x.name}</b>(${x.n}回、逆は${x.other}回)`), ...w.spots.filter(x => x.level === 'sure' && x.diff < 0).sort((a, b) => a.diff - b.diff).map(x => `<b>${x.name}</b>が苦手(一致率${pc(x.same)}、同じ難しさのほかの場面は${pc(x.expect)})`)].slice(0, 5), w.n ? 'はっきりした苦手や癖は、まだありません。' : '検討済みの対局がまだありません。') : WAIT)}</ul>
      <p class="small soft">ここに出すのは「はっきり」と判定したものだけです。</p></section>
    ${S ? trust(R) : ''}`;
  },
  visits(R) {
    const d = span(), hs = R.hs, by = new Map(), ppl = new Map(); for (const h of hs) { const k = new Date(h.at + 9 * 36e5).toISOString().slice(0, 10); by.set(k, (by.get(k) || 0) + 1); if (!ppl.has(k)) ppl.set(k, new Set()); ppl.get(k).add(h.player); }
    const g = d.map(x => ({ day: x.day, n: by.get(x.day) || 0, p: ppl.get(x.day)?.size || 0 })), a7 = returns(hs, 7, today()), a30 = returns(hs, 30, today()), ret = (w, n) => w.n ? `${w.n}人中${w.k}人、95%の範囲 ${pc(w.lo, 0)}〜${pc(w.hi, 0)}` : `まだ計算できません(最初の対局から${n}日以上たった人がいません)`, newp = d.reduce((t, x) => t + x.fresh, 0);
    return sec('日ごとの訪問', weekText(), '<div class="key"><span><i class="new"></i>初めて</span><span><i class="back"></i>2回目以降</span></div>' + fig('fv', '日ごとに訪れた端末の数', e => columns(e, d, q => `${q.day} 訪れた端末 ${q.n}台(初めて ${q.fresh}、2回目以降 ${q.n - q.fresh})`)),
      grid(['日', '訪問', '初めて', '2回目以降', '打った人', '対局'], d.slice(-60).reverse().map(x => [x.day, x.n, x.fresh, x.n - x.fresh, ppl.get(x.day)?.size || 0, by.get(x.day) || 0])) + '<p class="small soft">同じ端末は1日1回だけ数えます。ブラウザのデータを消した人や別の端末は、初めてとして数えます。増減の判定は今日を除く丸1日の記録で行い、日ごとのばらつきの大きさも計算に入れています。日付は日本時間です。</p>')
    + sec('日ごとの対局', `${d.length}日間で${num(hs.length)}局。1日平均${(hs.length / d.length).toFixed(1)}局です。`, fig('fh', '日ごとの対局数', e => columns(e, g.map(x => ({ ...x, fresh: 0 })), q => `${q.day} ${q.n}局(${q.p}人)`)))
    + sec('また来ているか', '', `<dl class="tiles two">${tile('7日以内にまた打った人', a7.n ? pc(a7.r, 0) : '–', ret(a7, 7))}${tile('30日以内にまた打った人', a30.n ? pc(a30.r, 0) : '–', ret(a30, 30))}</dl><p class="small soft">同意して対局を送った人についての数字です。まだ日数がたっていない人は除いて計算します(入れると低く出てしまうため)。初めての訪問は期間中${num(newp)}台でした。</p>`)
    + (hs.length ? sec('よく打たれる時間', '色が明るいほど対局が多い時間です(日本時間、3時間ごと)。', heat(hs)) : '');
  },
  power(R) {
    const S = R.strength; if (!S) return WAIT; if (!S.n) return empty;
    const sk = S.sk, L = S.learn[0], rows = [{ name: '実際の点数', est: S.raw.diff, lo: S.raw.lo, hi: S.raw.hi }, { name: '牌の運を除いた点数', sub: `検討済み${S.reviewed}局で補正`, est: S.adj.diff, lo: S.adj.lo, hi: S.adj.hi }]; if (S.head?.kind === 'people') rows.push({ name: '平均的なプレイヤー', sub: '打つ局数の多い人に偏らない平均', est: S.head.mean, lo: S.head.lo, hi: S.head.hi });
    const top = sk?.list ?? [], pl = R.places;
    return few(S.U) + sec('kdensと比べた強さ', power(S), forest(rows, 1, '点') + note, `<p>単位は1局あたりの点で、0がkdensと互角です。「牌の運を除いた点数」は、同じ牌山であなたの席をkdensが打った結果を使い、牌が良かった・悪かった分を差し引いたものです。結果が片寄ることはなく、運の分だけ範囲が狭くなります。</p><p>いまのデータで見分けられるのは、1局あたり約${S.head ? (2.8 * S.head.se).toFixed(1) : '–'}点以上の差です(8割の確率で見つけられる大きさ)。</p>`)
    + (sk && !who ? sec('1人ずつの実力', `人による実力の差(標準偏差)は、1局あたり約<b>${sk.tau.toFixed(1)}点</b>と推定されます(95%の範囲 ${sk.lo.toFixed(1)}〜${sk.hi.toFixed(1)}点)。`, forest(top.slice(0, 30).map(p => ({ name: names.get(p.id), sub: p.n + '局', who: names.get(p.id), est: p.est, lo: p.est - 1.96 * p.sd, hi: p.est + 1.96 * p.sd })), 1, '点') + `<p class="small soft">5局以上打った人、上位30人まで。局数が少ない人ほど、全体の平均に寄せてあります。帯が重なる人どうしの順位は、まだ決まっていません。名前を押すと、その人だけの分析になります。</p>`,
      grid(['人', '局数', 'そのままの平均', '実力の推定', '95%の範囲', 'kdensより強い確率'], top.map(p => [names.get(p.id), p.n, sg(p.raw), sg(p.est), `${sg(p.est - 1.96 * p.sd)}〜${sg(p.est + 1.96 * p.sd)}`, pc(phi(p.est / p.sd), 0)])) + `<p class="small soft">「そのままの平均」は牌の運を除いた点数の平均です。1局ごとの運による散らばりは約${sk.sd.toFixed(0)}点あり、実力の差よりずっと大きいので、少ない局数の成績はほとんど運です。</p>`) : '')
    + sec('点差が生まれた所', S.flow.some(x => x.level === 'sure') ? '「はっきり」と出た所が、差の主な原因です。' : 'どこで差が付いたかは、まだはっきりしません。', forest(S.flow.map(x => ({ name: x.name, est: x.diff, lo: x.lo, hi: x.hi, level: x.level })), 1, '点') + note, grid(['内訳', 'プレイヤー', 'kdens', '差'], S.flow.map(x => [x.name, sg(x.me), sg(x.ai), sg(x.diff)])) + '<p class="small soft">1局あたりの点です。全部を足すと、実際の点数のkdensとの差になります。</p>')
    + sec('打つほど強くなっているか', L.diff == null ? '15局以上打った人が8人になると判定できます。' : `局数が2倍になるごとに、牌の運を除いた点数は1局あたり${sg(L.diff)}点変わっています(95%の範囲 ${sg(L.lo)}〜${sg(L.hi)})。${L.level === 'sure' ? `<b>${L.diff > 0 ? '上達している' : '下がっている'}と言えます。</b>` : '上達しているとも、していないとも、まだ言えません。'}`, '<p class="small soft">同じ人の前と後を比べています。強い人だけが残ることの影響は受けません。</p>')
    + sec('強さと結び付いている打ち方', !R.links ? '分析中…' : R.links.list ? '人どうしを比べて、その傾向が強い人ほど成績が良いかを調べました。' : `20局以上打った人が12人になると分析できます(いま${R.links.k}人)。`, R.links?.list ? forest(R.links.list.map(x => ({ name: x.name, sub: x.k + '人', est: x.r ?? null, level: x.level })), 2) + '<p class="small soft">右ほど「その傾向が強い人ほど成績が良い」、左ほど「悪い」という関係です。一緒に動いているだけで、原因とは限りません。同じ局の偶然で関係が出ないよう、別々の局の成績と比べています。</p>' : '')
    + sec('席・長さ・時間帯・曜日', S.cuts.some(c => c.level === 'sure') ? '' : '成績がはっきり変わる条件は、見つかっていません。', S.cuts.map(c => `<details class="cut"><summary>${c.name} ${badge(c.level)}</summary>${forest(c.rows.map(x => ({ name: x.name, sub: `${x.n}局・${x.people}人`, est: x.diff ?? null, lo: x.lo, hi: x.hi, text: x.diff == null ? '–' : undefined })), 1, '点')}<p class="small soft">同じ人の中で比べた差です。強い人が夜に多い、といった偏りは取り除いてあります。${c.p == null ? '比べるには、10局以上の区分が2つ以上必要です。' : ''}</p></details>`).join(''))
    + (pl?.n ? sec('4局・16局の順位', `最後まで打った${pl.n}対局の平均順位は<b>${pl.rank.mean.toFixed(2)}位</b>です(互角なら2.5位)。`, grid(['順位', '回数', '割合', '95%の範囲'], pl.list.map((w, i) => [`${i + 1}位`, w.k, pc(w.r), `${pc(w.lo, 0)}〜${pc(w.hi, 0)}`]))) : '');
  },
  style(R) {
    const S = R.style; if (!S) return WAIT; if (!R.hs.length) return empty;
    const sure = S.list.filter(x => x.level === 'sure'), rel = x => x.diff == null || !x.ai ? null : x.diff / x.ai * 100, v = (x, y) => y == null ? '–' : x.kind === 'r' ? pc(y) : y.toFixed(x.d);
    const row = x => ({ name: x.name, sub: x.luck ? '運なので判定しません' : x.good ? (x.good > 0 ? '高いほど良い' : '低いほど良い') : '', est: rel(x), lo: x.se && x.ai && x.level !== 'few' ? x.lo / x.ai * 100 : null, hi: x.se && x.ai && x.level !== 'few' ? x.hi / x.ai * 100 : null, text: `${v(x, x.me)}<small>kdens ${v(x, x.ai)}</small>`, level: x.luck ? null : x.level }), part = (t, a, b) => `<h3>${t}</h3>${forest(S.list.slice(a, b).map(row), 0, '%').replace(/<small>[+−0-9]+〜[+−0-9]+<\/small>/g, '')}`;
    return few(S.U) + sec('kdensとの違い', sure.length ? '' : 'はっきり違う点は、まだありません。', (sure.length ? `<ul>${sure.map(x => `<li>${says(x)}</li>`).join('')}</ul>` : '') + part('和了と放銃', 0, 5) + part('聴牌と速さ', 5, 11) + part('鳴きと配牌', 11, 15) + '<p class="small soft">グラフは、kdensより何%多いか・少ないかです。帯が中央の線にかかっていれば、差があるとは言えません。数字は実際の値です。</p>',
      grid(['項目', 'プレイヤー', 'kdens', '差', '95%の範囲', 'p値'], S.list.map(x => { const k = x.kind === 'r' ? 100 : 1, d = x.kind === 'r' ? 1 : x.d; return [x.name, v(x, x.me), v(x, x.ai), x.diff == null ? '–' : sg(x.diff * k, d), x.se && x.p != null ? `${sg(x.lo * k, d)}〜${sg(x.hi * k, d)}` : '–', x.p == null ? '–' : x.p < 0.001 ? '0.001未満' : x.p.toFixed(3)]; })) + `<p class="small soft">同じ卓のkdens 3人と比べています。誤差は${S.U.many ? '人ごと' : '局ごと'}にまとめ、たくさんの項目を比べることも計算に入れて判定しています。</p>`)
    + sec('聴牌までの速さ', 'その巡目までに聴牌した局の割合です。', KEY2 + fig('fr', '聴牌までの速さ', e => lines(e, S.ready[0], S.ready[1]))) + sec('和了までの速さ', 'その巡目までに和了した局の割合です。', KEY2 + fig('fw', '和了までの速さ', e => lines(e, S.win[0], S.win[1])));
  },
  fans(R) {
    const F = R.fans; if (!F) return WAIT; if (!F.W && !F.V) return empty;
    const row = x => ({ name: x.name, sub: x.pt + '番', a: x.me, b: x.ai, ta: pc(x.me), tb: pc(x.ai), level: x.level }), sure = F.list.filter(x => x.level === 'sure'), big = F.list.filter(x => x.pt >= 6), small = F.list.filter(x => x.pt < 6);
    return few(F.U) + sec('和了したときの役', sure.length ? `kdensとはっきり違う役: ${sure.map(x => `<b>${x.name}</b>(${x.me > x.ai ? '多い' : '少ない'})`).join('、')}` : 'kdensとはっきり違う役は、まだありません。', '<h3>6番以上</h3>' + bars(big.slice(0, 20).map(row)) + `<p class="small soft">プレイヤーの全${F.W}和了と、kdens 3人の全${F.V}和了のうち、その役が付いた割合です。1回の和了に複数の役が付くので、足すと100%を超えます。</p>`,
      '<h3>6番未満</h3>' + bars(small.map(row)) + grid(['役', '番', 'プレイヤー', '回数', 'kdens', '回数', 'p値'], F.list.map(x => [x.name, x.pt, pc(x.me), x.a, pc(x.ai), x.b, x.p == null ? '–' : x.p < 0.001 ? '0.001未満' : x.p.toFixed(3)])))
    + sec('和了の大きさ', '', bars(F.bands.map(b => ({ name: b.b > 99 ? b.a + '番以上' : `${b.a}〜${b.b}番`, a: F.W ? b.me / F.W : 0, b: F.V ? b.ai / F.V : 0, ta: F.W ? pc(b.me / F.W) : '–', tb: F.V ? pc(b.ai / F.V) : '–' }))));
  },
  weak(R) {
    const W = R.weak; if (!W) return WAIT; if (!W.n) return '<p class="soft">検討済みの対局が、まだありません。</p>';
    const ord = { sure: 0, hint: 1, open: 2, few: 3 }, H = [...W.habits].sort((a, b) => ord[a.level] - ord[b.level] || a.p - b.p), found = H.filter(x => x.level === 'sure' || x.level === 'hint'), S = k => W.spots.filter(x => x.kind === k && x.diff != null).sort((a, b) => a.diff - b.diff).map(x => ({ name: x.name, sub: `${num(x.n)}手`, est: x.p == null ? null : x.diff * 100, lo: x.lo == null ? null : x.lo * 100, hi: x.hi == null ? null : x.hi * 100, text: x.p == null ? '–' : undefined, level: x.level })), L = W.learn[0];
    return (W.many || who ? '' : `<p class="warn">偏りのない15人以上のデータになるまでは、打っている${W.k}人についての結果です。</p>`) + sec('よくある癖', found.length ? '' : 'はっきりした癖は、まだ見つかっていません。', found.length ? `<ul class="says">${found.map(x => `<li><b>${x.name}</b> ${badge(x.level)}<div>${x.n}回(逆は${x.other}回)${x.tip ? `<br><span class="soft">${x.tip}</span>` : ''}</div></li>`).join('')}</ul>` : '', grid(['癖', '回数', '逆の回数', 'p値'], H.map(x => [x.name, x.n, x.other, x.p < 0.001 ? '0.001未満' : x.p.toFixed(3)])) + '<p class="small soft">kdensと違う手を選んだ場面で、どちらに偏っているかです。全体的な雑さの分は差し引き、似た癖は一番はっきりしたものにまとめています。</p>')
    + sec('得意・苦手な局面', `kdensと同じ手を選んだ割合は、全体で<b>${pc(W.same)}</b>です(${num(W.moves)}手)。`, '<h3>打牌</h3>' + forest(S(0), 1, 'pt') + '<h3>鳴きの判断</h3>' + forest(S(1), 1, 'pt') + `<p class="small soft">左ほど苦手、右ほど得意です。難しい場面ほど一致しにくいので、同じ難しさのほかの場面と比べた差(ポイント)で見ています。kdensと違う手がすべて悪い手とは限りません。最近の検討済み${num(W.n)}局(最大${num(DEEP)}局)が対象です。</p>`,
      grid(['局面', '手数', '一致率', '同じ難しさのほかの場面', '差'], W.spots.filter(x => x.n).map(x => [x.name, num(x.n), pc(x.same), pc(x.expect), x.diff == null ? '–' : sg(x.diff * 100)])))
    + sec('打つほどkdensに近づいているか', L.diff == null ? '15局以上検討した人が8人になると判定できます。' : `局数が2倍になるごとに、一致率は${sg(L.diff * 100, 2)}ポイント変わっています(95%の範囲 ${sg(L.lo * 100, 2)}〜${sg(L.hi * 100, 2)})。${L.level === 'sure' ? `<b>${L.diff > 0 ? '近づいている' : '離れている'}と言えます。</b>` : '変化があるとは、まだ言えません。'}`, '');
  },
  people(R) {
    const T = R.table; if (!T) return WAIT; if (!T.length) return empty;
    const last = [...R.hs].reverse().slice(0, 50), rate = w => `${pc(w.r)}<small>${pc(w.lo, 0)}〜${pc(w.hi, 0)}</small>`;
    return sec('1人ずつの成績', '人の名前を押すと、全部の分析がその人だけのものになります。', grid(['人', '局数', '1局平均', '実力の推定', '和了率', '放銃率', '和了の番数', '鳴いた局', 'kdensとの一致率', '日数', '最初の日', '最後の日'], T.slice(0, 200).map(p => [`<button class="link" data-who="${names.get(p.id)}">${names.get(p.id)}</button>`, p.n, sg(p.avg), p.est == null ? '–' : `${sg(p.est)}<small>${sg(p.est - 1.96 * p.sd)}〜${sg(p.est + 1.96 * p.sd)}</small>`, rate(p.win), rate(p.lose), p.fan == null ? '–' : p.fan.toFixed(1), rate(p.open), pc(p.agree), p.days, p.first, p.last])) + '<p class="small soft">P1、P2…は局数の多い順に付けた仮の名前です。だれなのかは分かりません。小さい字は95%の範囲です。</p><button data-csv="1">対局の一覧をCSVで保存</button>')
    + sec('最近の対局', `新しい順に${last.length}局です。`, grid(['日時', '人', '席', '結果', '点', '一致率'], last.map(h => { const r = h.result, q = h.an ? spots(rules, h) : [], fan = r.type === 'draw' ? '' : r.fans.slice().sort((a, b) => b[1] - a[1]).slice(0, 2).map(f => FAN_JP[f[0]]).join('・'); return [jp(h.at), names.get(h.player), `${WIND[r.quan ?? h.quan]}場${WIND[h.seat]}家`, r.type === 'draw' ? '流局' : `${r.winner === h.seat ? r.type === 'tsumo' ? 'ツモ和了' : 'ロン和了' : r.from === h.seat && r.type === 'ron' ? '放銃' : 'ほかの人の和了'} ${r.fan}番<small>${fan}</small>`, sg(r.scores[h.seat], 0), q.length ? pc(q.filter(x => x.same).length / q.length, 0) : '–']; })));
  },
};
const jp = at => new Date(at + 9 * 36e5).toISOString().slice(5, 16).replace('T', ' ').replace('-', '/');
const phi = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), p = Math.exp(-z * z / 2) * 0.3989423 * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - p : p; };
/** What the answers rest on. */
function trust(R) {
  const S = R.strength, U = S.U, n = S.n, goals = [[n >= 300, '300局以上', `${num(n)}局`], [U.k >= 30, '30人以上', `${U.k}人`], [U.eff >= 15, '特定の人に偏らない', `実質${U.eff.toFixed(1)}人分`], [n > 0 && S.reviewed / n >= 0.6, '6割以上が検討済み', n ? pc(S.reviewed / n, 0) : '–']];
  return who ? '' : sec('データの信頼度', goals.every(g => g[0]) ? '細かい違いまで判定できる量があります。' : 'まだ足りない所があります。足りない間は「差は不明」が多く出ますが、間違った結論を出さないためです。', `<ul class="goals">${goals.map(([ok, t, v]) => `<li><span class="${ok ? 'ok' : 'no'}">${ok ? '十分' : '不足'}</span>${t}<b>${v}</b></li>`).join('')}</ul>${bad ? `<p class="small soft">ルールどおりに再現できず、除いた対局が${bad}局あります。</p>` : ''}<p class="small soft">データは、同意して送った人の分だけです。同意しなかった人は違う打ち方かもしれないので、「サイトの利用者全員」の結果とは言い切れません。</p>`);
}
function csv() {
  const q = x => `"${String(x).replace(/"/g, '""')}"`, rows = [['日時(日本時間)', '人', '対局', '局', '長さ', '場風', '席', '結果', '番数', '点', '役'], ...res.hs.map(h => { const r = h.result; return [new Date(h.at + 9 * 36e5).toISOString().slice(0, 19).replace('T', ' '), names.get(h.player), h.match, h.no + 1, h.len, WIND[h.quan], WIND[h.seat], r.type === 'draw' ? '流局' : r.winner === h.seat ? '和了' : r.type === 'ron' && r.from === h.seat ? '放銃' : 'ほかの人の和了', r.fan ?? '', r.scores[h.seat], r.type === 'draw' ? '' : r.fans.map(f => FAN_JP[f[0]]).join('・')]; })];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `mcr-${today()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
session ? load() : login();
