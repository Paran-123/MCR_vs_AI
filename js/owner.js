// The owner's page: signs in to the store and shows the report. What protects the data is the store itself (tools/collect.sql):
// it gives rows to the owner's sign-in only, so this page can be public without showing anything.
import { STORE } from './collect.js?v=66e43771';
import { Rules } from './engine.js?v=66e43771';
import { clean, report, people, DEEP } from './report.js?v=66e43771';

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
  all = null; old = '';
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
        rules ??= await Rules.load(await (await fetch(new URL('../mcr.wasm', import.meta.url))).arrayBuffer());
        const c = await clean(rules, [...rows.values()], quiet ? null : p => busy(`対局を確認中… ${Math.round(p * 100)}%`));
        if (!session) return;
        all = c.hs; bad = c.bad; names = new Map(people(all).map(p => [p.id, p.name])); if (who && ![...names.values()].includes(who)) who = '';
      }
      at = new Date();
      if (!$('#days')) frame(); else if (!quiet || fresh) frame(); else if (moved) numbers(); stamp();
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
async function leave() { const s = session; session = null; all = null; visits = []; rows.clear(); last = null; keep.set(null); if (s) await ask('/auth/v1/logout', { method: 'POST', headers: { authorization: 'Bearer ' + s.a } }).catch(() => {}); }

const today = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), DAY = 864e5;
/** Another choice: the old report would be misleading meanwhile. */
const fresh = () => { old = ''; $('#rep').innerHTML = '<p class="soft" role="status">分析中…</p>'; show(); };
function frame() {
  const l = people(all), y = scrollY;
  main.innerHTML = `<div class="head"><h1>管理サイト</h1><button id="out">ログアウト</button></div><p id="at" class="small soft"></p>
    <div class="bar"><label>期間 <select id="days">${[[0, '全期間'], [30, '直近30日'], [7, '直近7日']].map(([v, n]) => `<option value="${v}" ${v === days ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>人 <select id="who"><option value="">全員</option>${l.map(p => `<option value="${names.get(p.id)}" ${names.get(p.id) === who ? 'selected' : ''}>${names.get(p.id)}(${p.l.length}局)</option>`).join('')}</select></label><button id="again">今すぐ更新</button></div><div id="body"></div>`;
  $('#out').onclick = async () => { await leave(); login(); }; $('#again').onclick = () => load();
  $('#days').onchange = e => { days = +e.target.value; fresh(); }; $('#who').onchange = e => { who = e.target.value; fresh(); };
  show(); scrollTo(0, y);
}
/** Every day of the span, also those without a visit. */
function span() {
  const v = new Map(visits.map(x => [x.day, x])), end = Date.parse(today()), from = days ? end - (days - 1) * DAY : visits.length ? Math.min(Date.parse(visits[0].day), end) : end, out = [];
  for (let t = from; t <= end; t += DAY) { const d = new Date(t).toISOString().slice(0, 10), x = v.get(d); out.push({ day: d, n: x?.devices ?? 0, fresh: Math.min(x?.fresh ?? 0, x?.devices ?? 0) }); }
  return out;
}
function chart(el, d) {
  const W = el.clientWidth, H = 190, l = 34, b = 22, t = 8, top = Math.max(4, ...d.map(x => x.n)), step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 1e4].find(s => top / s <= 4) ?? top, hi = Math.ceil(top / step) * step, y = v => t + (H - t - b) * (1 - v / hi), w = (W - l) / d.length, bw = Math.max(1, Math.min(24, w - 2)), x = i => l + w * i + (w - bw) / 2;
  let s = ''; for (let v = 0; v <= hi; v += step) s += `<path class="grid" d="M${l} ${y(v)}H${W}"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const gap = Math.ceil(d.length / Math.max(2, Math.floor((W - l) / 64)));
  d.forEach((q, i) => { const old = q.n - q.fresh, h1 = y(0) - y(old), h2 = y(0) - y(q.fresh); if (old) s += `<rect class="fback" x="${x(i)}" y="${y(old)}" width="${bw}" height="${h1}"/>`; if (q.fresh) s += `<rect class="fnew" x="${x(i)}" y="${y(q.n)}" width="${bw}" height="${Math.max(1, h2 - (old && h2 > 4 ? 2 : 0))}"/>`; if ((d.length - 1 - i) % gap === 0) s += `<text x="${Math.min(W - 16, Math.max(l + 14, x(i) + bw / 2))}" y="${H - 5}" text-anchor="middle">${+q.day.slice(5, 7)}/${+q.day.slice(8)}</text>`; });
  el.innerHTML = s + `<rect class="hit" x="${l}" y="0" width="${W - l}" height="${H}"/>`;
  const tip = i => { const q = d[i]; $('#tip').textContent = `${q.day} 訪れた端末 ${q.n}台(初めて ${q.fresh}、2回目以降 ${q.n - q.fresh})`; };
  el.onpointermove = el.onpointerdown = e => tip(Math.max(0, Math.min(d.length - 1, Math.floor((e.clientX - el.getBoundingClientRect().left - l) / w)))); tip(d.length - 1);
}
/** The report's small Markdown as HTML. */
export function html(md) {
  const out = [], line = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'); let rows = null;
  const end = () => { if (rows) { const [h, , ...b] = rows, c = (r, t) => r.slice(1, -1).split('|').map(x => `<${t}>${line(x.trim())}</${t}>`).join(''); out.push(`<div class="scroll" tabindex="0"><table><thead><tr>${c(h, 'th')}</tr></thead><tbody>${b.map(r => `<tr>${c(r, 'td')}</tr>`).join('')}</tbody></table></div>`); rows = null; } };
  for (const s of md.split('\n')) { if (s.startsWith('|')) { (rows ??= []).push(s); continue; } end(); if (s.startsWith('## ')) out.push(`<h2>${line(s.slice(3))}</h2>`); else if (s) out.push(`<p>${line(s)}</p>`); }
  end(); return out.join('');
}
const since = () => days ? Date.parse(today()) - 9 * 36e5 - (days - 1) * DAY : -Infinity;
const chosen = () => all.filter(h => h.at >= since() && (!who || names.get(h.player) === who));
/** Figures and chart of the visits. */
function numbers() {
  const d = span(), hs = chosen(), sum = f => d.reduce((t, x) => t + f(x), 0), total = sum(x => x.n), num = x => x.toLocaleString('ja-JP'), now = d.at(-1), tile = (k, v, s = '') => `<div><dt>${k}</dt><dd>${v}<small>${s}</small></dd></div>`;
  $('#top').innerHTML = `<dl class="tiles">${tile('今日の訪問', num(now.n) + '台', `うち初めて${now.fresh}台`)}${tile('初めて訪れた端末', num(sum(x => x.fresh)) + '台', 'この期間の合計')}${tile('1日平均', (total / d.length).toFixed(1) + '台', `${d.length}日間`)}${tile(who ? 'この人の対局' : '集まった対局', num(hs.length) + '局', who || `${new Set(hs.map(h => h.player)).size}人`)}</dl>
    <h2>日ごとの訪問</h2><div class="key"><span><i class="new"></i>初めて</span><span><i class="back"></i>2回目以降</span></div><svg id="v" role="img" aria-label="日ごとに訪れた端末の数"></svg><p id="tip"></p>
    <p class="small soft">同じ端末は1日1回だけ数えます。ブラウザのデータを消した人や別の端末は、初めてとして数えます。日付は日本時間です。</p>`;
  const draw = () => { const e = $('#v'); if (e?.clientWidth) chart(e, d); }; draw(); numbers.ro?.disconnect(); numbers.ro = new ResizeObserver(draw); numbers.ro.observe($('#v'));
}
let old = '';
async function show() {
  const me = ++run; if (!$('#top')) $('#body').innerHTML = `<div id="top"></div><div id="rep">${old || '<p class="soft" role="status">分析中…</p>'}</div>`;
  numbers();
  const put = s => { if (me === run && $('#rep')) $('#rep').innerHTML = s; }, hs = chosen();
  await new Promise(r => setTimeout(r, 30));
  // while it works, what was there stays on the page
  try { const t = await report(rules, hs, { names, one: !!who, bad: who ? 0 : bad, tell: p => { if (me !== run) throw new Error('stopped'); if (!old) put(`<p class="soft" role="status">分析中… ${Math.round(p * 100)}%</p>`); } }); if (me !== run) return; old = html(t) + `<p class="small soft">癖と局面は、最近の検討済み${DEEP.toLocaleString()}局までを使います。「傾向」は1項目だけ見れば珍しい差、「確か」は全項目を同時に比べても偶然とは言いにくい差です。</p>`; put(old); } catch (e) { if (me === run) put(`<p class="err">分析できませんでした: ${esc(e.message)}</p>`); }
}
session ? load() : login();
