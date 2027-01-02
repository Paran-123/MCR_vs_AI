import { Hand, Rules, A, decode, dealWalls, packWalls, unpackWalls, cryptoInt } from './engine.js?v=63660737';
import { AI } from './ai.js?v=63660737';
import { Store } from './store.js?v=63660737';
import { Desk } from './desk.js?v=63660737';
import { grade, summary, riskOf, valueOf, robOf, callsOf, complete, unseen } from './analysis.js?v=63660737';
import { LEN, LENS, compute, matches, describe, wilson, facts, factCache, setModels } from './stats.js?v=63660737';
import { Models } from './models.js?v=63660737';
import { situations, spots, habits, typical, casesIn, cost, HABITS, lossOf } from './situ.js?v=63660737';
import { AIMS, MEANS } from './yaku.js?v=63660737';
import { Collect } from './collect.js?v=63660737';
import { compare, flow, pace, groups, growth, luck, choices, seats, byWaits, byCalls } from './deep.js?v=63660737';
import { sg, badge, legend, forest, bars, sorted, top2, val, styleRow, ledger, costText, waitParts, callParts } from './view.js?v=63660737';
import { REF } from './ref.js?v=63660737';
import { makeSheet, tile, meld, WIND, TILE_JP, FAN_JP, FAN_PT } from './tiles.js?v=63660737';

const $ = s => document.querySelector(s), app = $('#app');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const sign = (x, d = 0) => x == null ? '–' : (+x.toFixed(d) > 0 ? '+' : +x.toFixed(d) < 0 ? '−' : '') + Math.abs(x).toFixed(d);
const cls = x => x > 0 ? 'plus' : x < 0 ? 'minus' : '';
const pct = x => x == null ? '–' : (x * 100).toFixed(1) + '%';
/** The owner's page shows a hand of another player in this very screen: a frame that gets the hand from there, keeps nothing and sends nothing but its review back. */
const WATCH = parent !== self && location.hash === '#watch';
const WHO = ['あなた', '下家', '対面', '上家'];
const GR = { match: '一致', close: '次善', doubt: '疑問', far: '大差' };

const ls = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const DEFAULTS = { len: 16, land: matchMedia('(pointer:coarse)').matches, speed: 200, assist: false, numbers: false, onetap: false, v: 2 };
const cfg = { ...DEFAULTS, v: 0, ...ls.get('cfg', { v: 2 }) };
// These were on by default before v2 and got stored with any other change: switch them off once.
if (cfg.v < 2) { Object.assign(cfg, { assist: false, numbers: false, v: 2 }); ls.set('cfg', cfg); }
/** The player's own name, shown where the four players are listed. It stays on the device. At most 12 letters, without line breaks or marks that turn the text around. */
const letters = s => Intl.Segmenter ? [...new Intl.Segmenter('ja').segment(s)].map(x => x.segment) : [...s];
const nameOf = s => letters(String(s ?? '').normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, '').trim()).slice(0, 12).join('').slice(0, 60).trim();
const named = () => { if (!WATCH) WHO[0] = esc(nameOf(cfg.name) || 'あなた'); };
const nameRow = () => `<label class="opt name"><span>プレイヤー名</span><input id="name" type="text" value="${esc(cfg.name ?? '')}" placeholder="あなた" autocomplete="nickname" autocapitalize="off" spellcheck="false" enterkeyhint="done"></label>`;
named();
const CHOICES = [1, 8, 16];   // games of 4 hands can no longer be started; those played before stay in the records
if (!CHOICES.includes(cfg.len)) cfg.len = DEFAULTS.len;
if (![80, 200, 700].includes(cfg.speed)) cfg.speed = 200;
let rules, view = 'home', G = ls.get('game', null), T = null, R = null, waiting = null, sel = null, range = 'all', shown = 20;
// Asks the browser not to throw away the downloaded networks and the records when space runs low.
const typing = () => document.activeElement?.id === 'name';
const keep = () => { keep.done ??= navigator.storage?.persist?.().catch(() => {}) ?? true; };
const ai = new AI(() => { paintAI(); if (ai.state === 'ready') keep(); }), reviewed = r => complete(r.an), fresh = r => !((r.an?.v ?? 0) >= 5);
const VERSION = '63660737';   // set by tools/build_site.sh
const desk = new Desk(ai);
let fanMin = 6, fanAll = false, fanMode = 'in', part = 'sum';
const store = new Store(() => { if (['home', 'records', 'stats', 'data'].includes(view)) refresh(); });

const collect = new Collect(ls, () => store.list());

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2400); }
const hush = () => $('#toast').classList.remove('on');

// ---------- shell ----------
const TABS = ['home', 'records', 'stats', 'data'];
// Phones keep a page for up to 10 minutes and longer in an open tab, so the app asks the server itself which version is out.
// It reloads only from the four main pages, never during a hand or a review; records and the game in progress are stored.
let newest = VERSION, asked = 0;
async function update(byHand) {
  if (VERSION === 'dev') return;
  if (byHand || Date.now() - asked > 60000) {
    asked = Date.now();
    try { newest = (await (await fetch(location.pathname, { cache: 'reload' })).text()).match(/app\.js\?v=(\w+)/)?.[1] ?? newest; }
    catch { if (byHand) toast('確認できませんでした。通信状況を確かめてください'); return; }
  }
  if (newest === VERSION) { if (byHand) toast('最新版です'); return; }
  if (!byHand && (typing() || !TABS.includes(view) || analysing.size || !$('#sheet').hidden)) return;
  try { if (!byHand && sessionStorage.getItem('updated') === newest) return; sessionStorage.setItem('updated', newest); } catch { if (!byHand) return; }
  location.reload();
}
function go(v) {
  if (typing()) document.activeElement.blur();
  view = v; waiting = null; sel = null; closeSheet();
  $('#nav').hidden = !TABS.includes(v);
  for (const b of $('#nav').children) b.dataset.tab === v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  if (!WATCH) try { sessionStorage.setItem('view', v); } catch { /* ok */ }
  refresh(); app.scrollTop = 0; if (!WATCH) notice();
  if (TABS.includes(v)) update();
}
const TABLES = ['table', 'review'];
const PANEL = 284;   // review panel beside a landscape board
const isLand = () => document.body.classList.contains('land');
/** Window mode, safe areas and the hand tile. A portrait window can still show the table sideways (body.rot). */
let F = {};
function fit() {
  const b = document.body, on = TABLES.includes(view), vw = innerWidth, vh = innerHeight, rot = on && cfg.land && vh > vw, W = rot ? vh : vw, H = rot ? vw : vh, land = on && W > H;
  b.classList.toggle('play', on); b.classList.toggle('rot', rot); b.classList.toggle('land', land); b.classList.toggle('port', on && !land);
  const set = (k, v) => b.style.setProperty(k, v + 'px');
  set('--W', W); set('--H', H);
  if (!on) return;
  const cs = getComputedStyle($('#probe')), [top, right, bottom, left] = ['Top', 'Right', 'Bottom', 'Left'].map(k => parseFloat(cs['padding' + k]) || 0), rev = view === 'review';
  const inner = W - left - (land && rev ? PANEL + right : right);
  const hw = land ? Math.min((inner - 10) / 14.6, H * 0.15, 78) : rev ? Math.min((inner - 10) / 14.6, 50) : Math.min((inner - 12) / 7.45, H * 0.075, 64);
  F = { land, rev, inner, hw, H: H - top - bottom - (rev ? 14 : 0), key: [W, H, left, right, view].join() };
  set('--hw', hw); set('--inner', inner);
}
/** What the four seats need on the table: discards still lying there, melds and concealed tiles. */
const needs = (h, me) => [0, 1, 2, 3].map(j => { const p = (me + j) % 4; return { d: h.rivers[p].filter(x => x.taken == null).length, m: h.packs[p].map(k => k.t === 3 && !k.added ? 4 : 3), up: h.packs[p].map(k => !!k.added), c: h.hands[p].length }; });
const MS = 0.82, TH = 4 / 3, UP = (2 - TH) * MS;               // tiles beside the rivers, relative to a river tile; tile height; what an added kong stands out
/** How thick a side player's melds get in columns of the given length, in the order they are drawn. */
function stack(n, len) {
  let thick = 0, left = 0, up = false;
  for (let i = n.m.length; i--;) {
    const l = (n.m[i] + TH - 1) * MS + 0.15; if (l > left) { thick += MS * TH + 0.06; left = len; up = false; }
    if (n.up[i] && !up) { up = true; thick += UP; }
    left -= l;
  }
  return thick;
}
/** Fits the table into the free area with the largest river tile that works. All lengths in river tile widths. */
function layout(need, open, myRows) {
  const { land, rev, inner, hw, H } = F, melded = !land && !rev && need[0].m.length;
  const free = H - (land ? hw * TH + 8 : hw * TH * myRows + (melded ? hw * 0.8 : 0) + 14 + (rev ? 378 : 142) + (need[0].up.includes(true) ? hw * 0.32 : 0)), corner = land && !rev ? 46 : 0, top = 1.25 + (need[2].up.includes(true) ? UP : 0);
  const caps = land ? rev ? [7, 8, 9, 10, 11] : [11] : [6, 7], side = land ? [6] : rev ? [6, 7, 8] : [8, 9, 10];
  let best = null;
  for (const a of caps) for (const b of side) {
    const row = (j, n) => Math.max(1, Math.ceil(need[j].d / n)), r0 = row(0, a), r2 = row(2, a), r1 = Math.max(land ? 2 : 1, row(1, b)), r3 = Math.max(land ? 2 : 1, row(3, b)), hub = land ? 3 : 3.4;
    for (let w = Math.min(land ? 46 : 40, free / 6); w > 9 && !(best && w <= best.w); w -= 0.5) {
      const bh = free / w, bw = inner / w, len = bh - Math.max(1.2, corner / w), strip = j => {
        return { thick: (open ? Math.ceil(need[j].c / Math.max(1, Math.floor((len - 0.25) / MS))) * MS * TH : 0.8) + stack(need[j], len) + 0.1 };
      };
      const s1 = strip(1), s3 = strip(3), high = top + (r0 + r2) * TH + hub + 0.3, wide = a + 0.4 + (r1 + r3) * TH + s1.thick + s3.thick;
      if (high > bh || wide > bw || b > bh - 1.2 || (3 + TH) * MS > len) continue;
      best = { w, top, a, b, r0, r1, r2, r3, s1, s3, bh, bw, len, hub: Math.min(bh - high + hub, land ? 4.6 : 5.5), high: high - hub };
      break;
    }
  }
  if (!best) return { w: 9, top: 1.25, a: 11, b: 6, r0: 2, r1: 4, r2: 2, r3: 4, s1: { thick: 2 }, s3: { thick: 2 }, bh: free / 9, bw: inner / 9, len: free / 9 - 1.2, hub: 3, high: 8 };
  return best;
}
/**
 * The live table: one size and one place for everything from the first discard to the end, so nothing moves while you play.
 * Room for 20 discards per seat is set aside; a longer river goes on along its last row.
 */
function liveLayout() {
  if (liveLayout.key === F.key) return liveLayout.L;
  const { land, inner, hw, H } = F, N = 20, thick = land ? 1.95 : 1.7;
  const free = H - (land ? hw * TH + 8 : hw * TH * 2 + hw * 0.8 + 156);
  let L = null;
  for (const a of land ? [10, 11, 12] : [6, 7]) for (const b of land ? [6, 7] : [7, 8, 9, 10]) {
    const r = Math.ceil(N / a), q = Math.ceil(N / b), hub = land ? 2.5 : 3.2, high = 1.25 + 2 * r * TH + 0.3;
    const w = Math.min(land ? 42 : 36, free / (high + hub), inner / (a + 0.4 + 2 * q * TH + 2 * thick), free / (b + 1.25));
    if (L && w <= L.w) continue;
    const bh = free / w;
    L = { w, top: 1.25, a, b, r0: r, r1: q, r2: r, r3: q, s1: { thick }, s3: { thick }, bh, bw: inner / w, len: bh - Math.max(1.2, land ? 46 / w : 0), hub: Math.min(bh - high, land ? 4 : 5), high, live: true };
  }
  liveLayout.key = F.key; return liveLayout.L = L;
}
/** Largest scale at which a player's tiles fit into their strip; an added kong may stand out as far as the river does not reach. */
function stripScale(L, n, open, j) {
  const flat = { ...n, up: [] }, tall = n.up.includes(true), free = (cap, max) => (max - Math.min(max, Math.ceil(n.d / cap))) * TH;
  if (j === 2) return tall ? Math.min(1, (L.top - 0.06 + Math.max(0, L.bh - L.high - L.hub) / 2 + free(L.a, L.r2)) / (2 * MS + 0.05)) : 1;
  const room = L.s1.thick + Math.max(0, L.bw - 2 * L.s1.thick - L.a - 0.4 - (L.r1 + L.r3) * TH) / 2 + free(L.b, L.r1);
  for (let k = 1; k > 0.4; k -= 0.02) {
    const len = L.len / k;
    const conc = open ? Math.ceil(n.c / Math.max(1, Math.floor((len - 0.25) / MS))) * MS * TH : 0.8;
    if ((conc + stack(flat, len)) * k <= L.s1.thick + 0.02 && (!tall || (conc + stack(n, len)) * k <= room)) return k;
  }
  return 0.4;
}
/** Style of a box w × h (before turning) centred on x, y. */
const box = (x, y, w, h, deg) => `style="left:calc(var(--w)*${x.toFixed(3)});top:calc(var(--w)*${y.toFixed(3)});width:calc(var(--w)*${w.toFixed(3)});height:calc(var(--w)*${h.toFixed(3)});rotate:${deg}deg"`;
addEventListener('resize', () => { if (TABLES.includes(view)) { app.replaceChildren(); refresh(); } });
const live = v => { ai.setHold(v); desk.setHold(v); };
function refresh() { if (typing()) return;   // drawing again would close the keyboard
 live(view === 'table' && !!T && T.h.phase !== 'end'); fit();  ({ home, records, stats, data, table: drawTable, review: drawReview })[view](); }
function sheet(html) { const s = $('#sheet'); s.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; s.hidden = false; s.querySelector('button')?.focus({ preventScroll: true }); }
function closeSheet() { $('#sheet').hidden = true; $('#sheet').innerHTML = ''; }

function aiStatus() {
  if (ai.state === 'ready') return `<p class="small soft">kdens3 準備完了${ai.ms ? `・1手 約${Math.round(ai.ms)}ミリ秒` : ''}</p>`;
  if (ai.state === 'error') return `<p class="small">AIを読み込めませんでした: ${esc(ai.error)}</p><button data-do="loadai">もう一度読み込む</button>`;
  const p = ai.progress.reduce((a, b) => a + b, 0) / 3;
  return `<div class="bar"><i style="width:${p * 100}%"></i></div><p class="small soft num">kdens3を準備中 ${(p * 73).toFixed(0)} / 73 MB(初回だけ。Wi-Fi推奨)</p>`;
}
const loadingAI = () => ai.state === 'ready' ? '' : `<div class="aistat">${aiStatus()}</div>`, tell = m => parent.postMessage({ kdens: m }, location.origin);
function paintAI() { document.querySelectorAll('.aistat').forEach(e => { e.innerHTML = aiStatus(); }); }

// ---------- home ----------
function home() {
  const recs = store.list(), s = recs.length ? compute(recs) : null;
  app.innerHTML = `<div class="start"><div class="hero"><div><h1>kdens 国標麻雀</h1><p>IJCAI 2026大会AI「kdens3」3人と打ち、同じAIに検討してもらう卓です。</p></div>
    <div class="fan" aria-hidden="true">${[0, 1, 2, 12, 13, 14, 24, 25, 26].map(t => tile(t)).join('')}</div></div>
  <div class="page">
    ${G ? `<button class="pri" data-do="resume">続きから(${LEN[G.len]} ${G.no + 1}局目)</button>` : ''}
    ${nameRow()}
    <div class="seg" role="group" aria-label="対局の長さ">${CHOICES.map(n => `<button data-len="${n}" aria-pressed="${cfg.len === n}">${LEN[n]}</button>`).join('')}</div>
    <button class="${G ? '' : 'pri'}" data-do="start">${G ? '今の対局をやめて新しく始める' : '対局を始める'}</button>
    <div class="aistat">${aiStatus()}</div>
    ${s ? `<button class="figs" data-do="tostats" aria-label="成績を見る"><div><b class="${cls(s.total)}">${sign(s.total)}</b><span>累計 ${s.n}局</span></div><div><b class="${cls(s.score.mean)}">${sign(s.score.mean, 1)}</b><span>1局平均</span></div><div><b>${pct(s.win.me.r)}</b><span>和了率</span></div></button>`
      : '<p class="soft">まだ記録がありません。1局打つと、ここに累計成績が出ます。</p>'}
    <p class="small soft">8番縛り・花牌なし・各自34枚の牌山(大会と同じ形式)。起家はランダムです。</p>
    ${collect.on ? '<p class="small soft"><a href="terms.html">利用規約とデータの扱い</a></p>' : ''}
  </div></div>`;
}

// ---------- live game ----------
function newGame() {
  const len = cfg.len;
  G = { match: Date.now().toString(36) + '-' + cryptoInt(1e6).toString(36), len, no: 0, first: cryptoInt(4), total: [0, 0, 0, 0], hand: null };
  if (len === 1) G.quan = cryptoInt(4);
  newHand();
}
function newHand() {
  G.hand = { at: Date.now(), quan: G.quan ?? Math.floor(G.no / 4) % 4, seat: (G.first - G.no % 4 + 4) % 4, walls: packWalls(dealWalls()), moves: [] };
  ls.set('game', G); openHand();
}
function openHand() {
  const g = G.hand, h = new Hand(rules, { quan: g.quan, walls: unpackWalls(g.walls) });
  for (let i = 0; h.phase !== 'end' && i < g.moves.length;) { const c = {}; for (const p of h.deciders()) c[p] = g.moves[i++]; h.step(c); }
  T = { h, me: g.seat, logAt: h.log.length, calls: {}, nocall: false, token: {} };
  go('table');
  if (h.phase === 'end') finished(); else run(T);
}

async function run(t) {
  const { h, me } = t;
  try {
    while (h.phase !== 'end') {
      const began = performance.now(), who = h.deciders();
      const bots = Promise.all(who.filter(p => p !== me).map(async p => [p, await ai.choose(h.obs[p], h.options[p], 0)]));
      bots.catch(() => {});
      let mine;
      if (who.includes(me)) {
        const o = h.options[me];
        if (h.phase === 'claim' && t.nocall && !o.includes(A.HU)) mine = A.PASS;
        else {
          const turn = new Promise(ok => { waiting = ok; sel = null; if (view === 'table') drawTable(); });
          for (let p = 0; p < 4; p++) if (p !== me) ai.logits(h.obs[p], 1);   // their call decisions, while you think
          mine = await turn;
          ai.dropGuesses();
          if (T !== t) return;
        }
      }
      waiting = null; sel = null;
      if (view === 'table') drawTable();
      const c = Object.fromEntries(await bots);
      if (!who.includes(me)) await sleep(Math.max(0, cfg.speed - (performance.now() - began)));
      if (T !== t) return;
      if (mine !== undefined) c[me] = mine;
      h.step(c);
      G.hand.moves = h.moves; ls.set('game', G);
      if (announce(t) && view === 'table') { drawTable(); await sleep(cfg.speed + 230); t.calls = {}; if (T !== t) return; }
      if (view === 'table') drawTable();
    }
    finished();
  } catch (e) {
    if (T !== t) return;
    console.error(e);
    sheet(`<h2>対局を続けられません</h2><p>${esc(e.message)}</p><p class="soft small">ここまでの内容は残っています。</p><div class="btns"><button class="pri" data-do="retry">再読み込みして続ける</button><button data-do="leave">戻る</button></div>`);
  }
}
const CALL = { chi: '吃', peng: '碰', gang: '槓', angang: '暗槓', bugang: '加槓', ron: '和', tsumo: '自摸' };
function announce(t) {
  let any = false;
  for (const e of t.h.log.slice(t.logAt)) if (CALL[e.k]) { t.calls[e.p] = CALL[e.k]; any = true; }
  t.logAt = t.h.log.length;
  return any;
}

function finished() {
  live(false);
  const { h, me } = T, g = G.hand;
  if (!g.saved) {
    g.saved = `${g.at.toString(36)}-${G.match.split('-')[1]}-${G.no}`;
    const rec = { id: g.saved, match: G.match, no: G.no, len: G.len, at: g.at, quan: g.quan, seat: me, walls: g.walls, moves: h.moves.slice(), result: clean(h.result) };
    for (let j = 0; j < 4; j++) G.total[j] += h.result.scores[(me + j) % 4];
    ls.set('game', G);
    store.save(rec); collect.flush();
    review(rec).catch(() => {});
  }
  if (view === "table") { drawTable(); resultSheet(); }
}
const clean = r => JSON.parse(JSON.stringify(r));

/** Reviews that were cut off, because the page was closed or the phone put it to sleep for good, go on the next time it is open; then those with estimates of an older version. */
async function catchUp() {
  if (catchUp.on) return; catchUp.on = true;
  for (const r of store.list().filter(r => !reviewed(r)).sort((a, b) => fresh(b) - fresh(a) || b.at - a.at)) {
    if (ai.state === 'error') break;
    if (store.recs.get(r.id)?.del) continue;
    try { await review(r, true); } catch { /* the next time */ }
  }
  catchUp.on = false; if (catchUp.hid) { catchUp.hid = false; if (view === 'stats') refresh(); }
}
const analysing = new Map();
/** Runs the kdens review in the background, once per hand. quiet: nobody waits for it, so others go first. */
function review(rec, quiet) {
  if (reviewed(rec)) return Promise.resolve(rec);
  if (!analysing.has(rec.id)) {
    const job = { p: 0, quiet }, late = !fresh(rec);
    job.promise = desk.review(rec, !!quiet, p => { job.p = p; const e = $('#anp'); if (e && e.dataset.id === rec.id) e.style.width = p * 100 + '%'; }, (d, i, x) => {
      // what is there already is shown at once
      job.an = d ? { v: 0, d } : { ...(job.an ?? rec.an), d: (job.an ?? rec.an).d.slice() }; if (!d) job.an.d[i] = { ...job.an.d[i], ...x };
      if (R?.rec.id !== rec.id || reviewed(R.rec)) return;
      const none = !R.rec.an; R.rec = { ...rec, an: job.an }; if (view !== 'review') return;
      if (none) { drawReview(); if (!R.k) jump(1, true); } else if (job.an.d[i]?.k === R.k) drawReviewState();
    })
      .then(an => { const r = { ...rec, an: clean(an) }; if (WATCH) { tell({ id: rec.id, an: r.an }); return r; } if (!store.recs.get(rec.id)?.del) store.save(r, late && job.quiet); if (late && job.quiet) catchUp.hid = true; collect.flush(); return r; })
      .finally(() => analysing.delete(rec.id));
    job.promise.catch(() => {});
    analysing.set(rec.id, job);
  } else if (!quiet && analysing.get(rec.id).quiet) { analysing.get(rec.id).quiet = false; desk.hurry(rec.id); }
  return analysing.get(rec.id).promise;
}

function resultBody(r, h, me) {
  if (r.type === 'draw') return '<h2>流局</h2>';
  const j = (r.winner - me + 4) % 4, hand = h.hands[r.winner].slice();
  if (r.type === 'tsumo') hand.pop();
  const how = r.type === 'tsumo' ? 'ツモ和了' : `${WHO[(r.from - me + 4) % 4]}から和了`;
  return `<h2>${WHO[j]}の${how}${h.beaten?.includes(me) ? '(頭ハネ)' : ''}</h2>
    <div class="win">${h.packs[r.winner].map(k => meld(k, r.winner, true)).join('')}<span class="tiles">${hand.sort((a, b) => a - b).map(t => tile(t)).join('')}</span>${tile(r.tile, 'hot')}</div>
    <div class="fans">${r.fans.map(([id, n]) => `<span>${FAN_JP[id]}${n > 1 ? ' ×' + n : ''}</span><i>${FAN_PT[id] * n}</i>`).join('')}<span class="sum">合計</span><i class="sum">${r.fan}番</i></div>`;
}
const pts = (xs, sub) => `<div class="pts">${xs.map((x, j) => `<div>${WHO[j]}<b class="${cls(x)}">${sign(x)}</b>${sub ? `<span class="soft num">${sign(sub[j])}</span>` : ''}</div>`).join('')}</div>`;

function resultSheet() {
  const { h, me } = T, r = h.result, d = [0, 1, 2, 3].map(j => r.scores[(me + j) % 4]), last = G.no + 1 >= G.len;
  const rank = G.total.filter(x => x > G.total[0]).length + 1;
  sheet(`<div class="res"><div>${resultBody(r, h, me)}</div><div>${last && G.len > 1 ? `<h2>対局終了 ${rank}位</h2>` : ''}${pts(d, G.len > 1 ? G.total : null)}${G.len > 1 ? `<p class="small soft">下段は${G.no + 1}局目までの合計です。</p>` : ''}
    <div class="btns"><button class="pri" data-do="${last ? 'end' : 'next'}">${last ? '終了する' : '次の局へ'}</button><button data-do="reviewnow">この局を検討</button></div></div></div>`);
}

// ---------- table drawing ----------
/** Discards from the owner's side of the table; called tiles move to the caller's meld. Slightly darker tiles were drawn and thrown straight away (ツモ切り). */
function river(h, p, cap, max, last) {
  const a = h.rivers[p], rows = [];
  a.map((d, i) => [d, last?.p === p && i === a.length - 1]).filter(([d]) => d.taken == null)
    .forEach(([d, hot], i) => (rows[Math.min(max - 1, Math.floor(i / cap))] ??= []).push(tile(d.tile, (d.tsumogiri ? 'tg ' : '') + (hot ? 'last' : ''))));
  return rows.map(r => `<div>${r.join('')}</div>`).join('');
}
function board(el, h, me, o = {}) {
  const last = h.log.findLast(e => e.k === 'play'), need = needs(h, me);
  const L = !o.fixed ? liveLayout() : o.fixed.key === F.key + o.open ? o.fixed.L : layout(o.need, o.open, 1);
  if (o.fixed) { o.fixed.key = F.key + o.open; o.fixed.L = L; o.fixed.small = L.hub * L.w < 74 || L.a * L.w < 126; if (o.fixed.small) o.takes = null; }   // no room in the middle: the panel shows them
  document.body.style.setProperty('--w', L.w + 'px');
  // Strips sit on the edges, the rivers and the hub in the middle of what is left.
  const y0 = L.top + Math.max(0, L.bh - L.high - L.hub) / 2, hy = y0 + L.r2 * TH + 0.1 + L.hub / 2, mid = L.a + 0.4 + (L.r1 + L.r3) * TH;
  const x0 = L.s3.thick + (L.bw - L.s1.thick - L.s3.thick - mid) / 2, hx = x0 + L.r3 * TH + 0.2 + L.a / 2, sy = Math.max(1.2 + L.b / 2, Math.min(hy, L.bh - L.b / 2)), ly = L.bh - L.len / 2;
  const RIVER = [box(hx, hy + L.hub / 2 + 0.1 + L.r0 * TH / 2, L.a, L.r0 * TH, 0), box(hx + L.a / 2 + 0.2 + L.r1 * TH / 2, sy, L.b, L.r1 * TH, -90), box(hx, hy - L.hub / 2 - 0.1 - L.r2 * TH / 2, L.a, L.r2 * TH, 180), box(hx - L.a / 2 - 0.2 - L.r3 * TH / 2, sy, L.b, L.r3 * TH, 90)];
  const STRIP = [, box(L.bw - L.s1.thick / 2, ly, L.len, L.s1.thick, -90), box(L.bw / 2, 0.57, Math.min(18, L.bw), 1.12, 180), box(L.s3.thick / 2, ly, L.len, L.s3.thick, 90)];
  const CALL = [[hx, hy + L.hub / 2 + 0.7], [hx + L.a / 2 + 1.6, sy], [hx, hy - L.hub / 2 - 0.7], [hx - L.a / 2 - 1.6, sy]];
  const wing = p => {
    const j = (p - me + 4) % 4, mine = h.hands[p].slice(), drew = h.phase === 'self' && h.turn === p && h.drawn != null ? mine.pop() : null;
    if (o.open) mine.sort((a, b) => a - b);
    const face = t => o.open ? tile(t) : '<i class="bk"></i>';
    const conc = j ? `<span class="conc">${mine.map(face).join('')}${drew == null ? '' : `<span class="drawn">${face(drew)}</span>`}</span>` : '';
    return `<div class="river" ${RIVER[j]}>${river(h, p, j % 2 ? L.b : L.a, L['r' + j], last)}</div>${j ? `<div class="strip p${j}" ${L.live ? STRIP[j].replace('style="', `style="--v:calc(var(--w)*${stripScale(L, need[j], o.open, j).toFixed(2)});`) : STRIP[j]}>${conc}<span class="melds">${h.packs[p].slice().reverse().map(k => meld(k, p, o.open)).join('')}</span></div>` : ''}${o.calls?.[p] ? `<div class="call" style="left:calc(var(--w)*${CALL[j][0]});top:calc(var(--w)*${CALL[j][1]})"><span>${o.calls[p]}</span></div>` : ''}`;
  };
  const plate = p => { const j = (p - me + 4) % 4; return `<div class="p${j} ${h.phase !== 'end' && h.turn === p ? 'turn' : ''}" aria-label="${WHO[j]}">${!j && L.live && cfg.name ? `<em>${WHO[0]}</em> ` : ''}<b class="${p ? '' : 'east'}">${WIND[p]}</b>${o.total ? ` <b>${sign(o.total[j])}</b>` : ''} <span class="soft">残${h.walls[p].length}</span>${(o.takes?.[j] ?? []).map(s => ` <i>${s}</i>`).join('')}</div>`; };
  patch(el, [...[0, 1, 2, 3].map(wing), `<div class="hub ${L.hub * L.w < 68 ? 'tight' : ''} ${o.takes ? 'takes' : ''} ${o.fixed && L.hub * L.w < 50 ? 'tiny' : ''}" ${box(hx, hy, L.a, L.hub, 0)}>${[0, 1, 2, 3].map(plate).join('')}<div class="mid"><strong>${o.title ?? WIND[h.quan] + '場'}</strong>${o.note ? `<div class="assist">${o.note}</div>` : ''}</div></div>`]);
}
/** Writes only the regions whose markup changed. */
function patch(root, parts) {
  parts.forEach((html, i) => { const el = root.children[i]; if (el.html !== html) { el.innerHTML = html; el.html = html; } });
}
const BOARD = '<div class="board">' + '<div class="cell"></div>'.repeat(5) + '</div>';
/** Your melds sit at the far right (above the hand in portrait play), scaled to leave the concealed tiles where they are. */
function myMelds(h, me) {
  const ks = h.packs[me], long = ks.reduce((a, k) => a + (k.t === 3 && !k.hidden && !k.added ? 3 + TH : k.t === 3 ? 4 : 2 + TH), 0) + 0.2 * ks.length;
  const room = F.inner / F.hw - 0.2, free = F.land || F.rev ? room - (14 - 3 * ks.length) - 0.55 : 7.3;
  return `<div class="mine" style="--w:calc(var(--hw)*${Math.min(F.land || F.rev ? 0.82 : 0.56, free / (long || 1)).toFixed(3)})">${ks.slice().reverse().map(k => meld(k, me, true)).join('')}</div>`;
}
function markSame() { document.querySelectorAll('.t.same').forEach(u => u.classList.remove('same')); if (sel != null) document.querySelectorAll(`.board .t[data-t="${sel}"]`).forEach(u => u.classList.add('same')); }
/** For each hand its waits with 8 fan: [tile, unseen copies, copies expected in the walls]. null until they are worked out, then the page is drawn again. */
const ahead = (h, me, hands) => {
  const V = view, k = R?.k; return desk.look(h, me, hands, () => { if (view !== V) return; if (V === 'table') drawTable(); else if (V === 'review' && R?.k === k) drawReviewState(); });
};
const inWall = l => l.some(w => w[2] == null) ? null : sum(l.map(w => w[2])).toFixed(1);
function assistBar(h, me) {
  const hand = h.hands[me].slice();
  if (hand.length % 3 === 2) { if (sel == null) return ''; hand.splice(hand.indexOf(sel), 1); }
  const l = ahead(h, me, [hand])?.[0]; if (!l?.length) return '';
  const all = inWall(l);
  const won = l.map(([t, n]) => { const o = { last: h.shown[t] === 3, quan: h.quan, seat: me }, fan = self => rules.fan(h.packs[me], hand, t, { ...o, self }).total; return [t, n, fan(false), fan(true)]; });
  const few = F.land, bare = few && (won.length > 3 || (won.length > 2 && won.some(w => w[2] < 8)));      // in the middle of the table there is little room
  return `<span>${few ? `待ち${sum(l.map(w => w[1]))}${all == null ? '' : ' 山' + all}` : `待ち${sum(l.map(w => w[1]))}枚${all == null ? '' : `・山に約${all}枚`}`}</span>${won.map(([t, n, ron, own]) => `<span>${tile(t)}${few ? '' : `残${n}・`}${bare ? '' : ron >= 8 ? ron + '番' : `${few ? 'ツモ' : 'ツモのみ'}${own}番`}</span>`).join('')}`;
}
function actButtons(h, me) {
  if (!waiting) return '';
  const o = h.options[me], b = [];
  for (const a of o) {
    const d = decode(a), t = d.tile;
    if (d.k === 'hu') b.unshift(`<button class="pri" data-act="1">和 ${(h.phase === 'self' ? h.fan : h.fans[me]).total}番</button>`);
    if (d.k === 'chi') b.push(`<button data-act="${a}">吃 <span class="tiles">${tile(t - 1)}${tile(t)}${tile(t + 1)}</span></button>`);
    if (d.k === 'peng') b.push(`<button data-act="${a}">碰 ${tile(t)}</button>`);
    if (d.k.endsWith('gang')) b.push(`<button data-act="${a}">${CALL[d.k]} ${tile(t)}</button>`);
    if (d.k === 'pass') b.push('<button class="pass" data-act="0">見送る</button>');
  }
  const pass = b.findIndex(x => x.includes('class="pass"'));
  if (pass >= 0) b.push(b.splice(pass, 1)[0]);
  return b.join('');
}
const nocallBtn = () => T?.h.phase === 'end' ? '' : `<button class="pass" data-do="nocall" aria-pressed="${!!T?.nocall}">鳴きなし</button>`;
/** Tile n of the hand always has the same place, counted from the left; only the tiles behind a gap move up. */
function handRow(h, me, live, x) {
  let ts = h.hands[me].slice(), drawn = null;
  if (h.phase === 'self' && h.turn === me && h.drawn != null) drawn = ts.pop();
  ts.sort((a, b) => a - b);
  const pick = x?.m ? pickOf(x) : null, btn = (t, i, c) => `<button ${live || x?.m ? '' : 'disabled'} class="${c} ${sel === t && handRow.at === i ? 'sel' : ''} ${pick === t ? 'pick' : ''}" data-tile="${t}" data-i="${i}" aria-label="${TILE_JP[t]}${live ? 'を切る' : 'の内訳を見る'}">${x?.r ? `<small class="${hot(riskOf(x, t))}">${short(riskOf(x, t))}</small>` : ''}${tile(t)}</button>`;
  return ts.map((t, i) => btn(t, i, '')).join('') + (drawn == null ? '' : btn(drawn, 13, 'drawn'));
}
function drawTable() {
  if (!T) return go('home');
  const { h, me } = T, my = waiting && h.phase === 'self', end = h.phase === 'end';
  const title = WIND[h.quan] + (G.len > 1 ? G.no % 4 + 1 + '局' : '場');
  let tb = app.querySelector('.tb');
  if (!tb) { app.innerHTML = `<div class="tb"><div class="menu"></div>${BOARD}<div class="assist"></div><div class="acts"></div><div class="hand"></div></div>`; tb = app.firstChild; }
  const note = cfg.assist && !end ? assistBar(h, me) : '';
  board(tb.children[1], h, me, { total: G.len > 1 ? G.total : null, calls: T.calls, open: end, title, note: F.land ? note : '' });
  patch({ children: [tb.children[0], ...[...tb.children].slice(2)] }, [`<button data-do="menu">メニュー</button>${nocallBtn()}`, F.land ? '' : note, actButtons(h, me), myMelds(h, me) + handRow(h, me, my)]);
  markSame();
}
/** After the first tap: start on the next player's move as if this tile goes through uncalled. */
function guess(t) {
  const g = G.hand, h = new Hand(rules, { quan: g.quan, walls: unpackWalls(g.walls) });
  for (let i = 0; i < T.h.moves.length;) { const c = {}; for (const p of h.deciders()) c[p] = T.h.moves[i++]; h.step(c); }
  h.step({ [T.me]: A.PLAY + t });
  if (h.phase === 'claim') h.step(Object.fromEntries(h.deciders().map(p => [p, A.PASS])));
  if (h.phase === 'self' && h.turn !== T.me) ai.logits(h.obs[h.turn], 1);
}
function act(a) { const w = waiting; if (!w || !T.h.options[T.me].includes(a)) return; waiting = null; w(a); }
function tapTile(t, i) {
  if (!waiting || T.h.phase !== 'self') return;
  if (cfg.onetap || (sel === t && handRow.at === i)) return act(A.PLAY + t);
  sel = t; handRow.at = i; drawTable();
  setTimeout(() => { if (sel === t && waiting) guess(t); }, 0);
}
function fanTable() {
  const by = {};
  FAN_JP.forEach((n, i) => { if (i && i !== 81) (by[FAN_PT[i]] ??= []).push(n); });
  sheet(`<h2>番数表(8番から和了)</h2>${Object.keys(by).sort((a, b) => b - a).map(v => `<div><b class="num">${v}番</b> <span class="small">${by[v].join('、')}</span></div>`).join('')}<button data-do="close">閉じる</button>`);
}

// ---------- records ----------
function outcome(r) {
  const x = r.result, s = r.seat;
  if (x.type === 'draw') return '流局';
  const main = x.fans.reduce((a, b) => FAN_PT[b[0]] > FAN_PT[a[0]] ? b : a, x.fans[0])[0];
  if (x.winner === s) return `${x.type === 'tsumo' ? 'ツモ' : 'ロン'} ${FAN_JP[main]} ${x.fan}番`;
  return x.type === 'ron' && x.from === s ? `放銃 ${x.fan}番` : `${WHO[(x.winner - s + 4) % 4]}の和了 ${x.fan}番`;
}
const day = t => new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const KINDS = { all: ['すべて', () => true], win: ['和了', r => r.result.winner === r.seat], lose: ['放銃', r => r.result.type === 'ron' && r.result.from === r.seat], far: ['大差の手', r => r.an && summary(r.an).far > 0] };
let kind = 'all';
function records() {
  const every = store.list(), ms = matches(every).map(m => ({ ...m, hands: m.hands.filter(KINDS[kind][1]) })).filter(m => m.hands.length), todo = store.list().filter(fresh).length;
  app.innerHTML = `<div class="page"><h1>牌譜</h1>${local()}
    ${todo ? `<div class="row between"><span class="soft">未検討 ${todo}局</span><button data-do="allreview" ${analysing.size ? 'disabled' : ''}>${analysing.size ? '検討中…' : 'まとめて検討'}</button></div>` : ''}
    ${every.length ? `<div class="seg" role="group" aria-label="絞り込み">${Object.entries(KINDS).map(([k, [n, f]]) => `<button data-kind="${k}" aria-pressed="${k === kind}">${n}<small class="num">${every.filter(f).length}</small></button>`).join('')}</div>` : ''}
    ${ms.length ? '' : every.length ? '<p class="soft">当てはまる局はありません。</p>' : '<p class="soft">対局すると、1局ごとに牌譜が自動で保存されます。</p>'}
    ${ms.slice(0, shown).map(m => `<div class="match"><div class="row between small"><span class="soft">${day(m.at)}・${LEN[m.len] ?? ''}${m.done || m.len === 1 ? '' : '(途中)'}</span>${m.len > 1 ? `<span class="num">${m.done ? m.rank + '位 ' : ''}<span class="${cls(m.total[0])}">${sign(m.total[0])}</span></span>` : ''}</div>
      ${m.hands.map(r => { const s = r.an && summary(r.an), x = r.result.scores[r.seat]; return `<button class="rec ${r.result.winner === r.seat ? 'won' : r.result.type === 'ron' && r.result.from === r.seat ? 'lost' : ''}" data-rec="${esc(r.id)}"><span class="soft small">${WIND[r.quan]}場${WIND[r.seat]}家</span><span>${outcome(r)}</span><b class="${cls(x)}">${sign(x)}</b><span class="tag num">${s ? s.rate == null ? '選択なし' : '一致 ' + Math.round(s.rate * 100) + '%' + (s.far ? `<small class="g-far">大差 ${s.far}手</small>` : '') : analysing.has(r.id) ? '検討中' : '未検討'}</span></button>`; }).join('')}</div>`).join('')}
    ${ms.length > shown ? '<button data-do="more">さらに表示</button>' : ''}</div>`;
}

// ---------- review ----------
async function openReview(rec, at) {
  const part = analysing.get(rec.id)?.an; if (part && !reviewed(rec)) rec = { ...rec, an: part };
  R = { rec, k: 0, line: 'real', open: true, back: view === 'table' || view === 'stats' ? view : 'records' };
  build(); go('review');
  if (!reviewed(rec)) {
    if (at != null) { R.k = Math.min(+at, R.steps.length); drawReviewState(); } else if (rec.an) jump(1, true);
    try { const r = await review(rec); if (R?.rec.id === rec.id) { const same = !!R.rec.an?.shadow; R.rec = r; build(); if (view === 'review') same ? drawReviewState() : drawReview(); } }
    catch (e) { toast('検討できませんでした: ' + e.message); }
  } else if (at != null) { R.k = +at; drawReviewState(); }
  else jump(1, true);
}
function build() {
  const rec = R.rec, moves = R.line === 'real' ? rec.moves : rec.an.shadow.moves, h = new Hand(rules, { quan: rec.quan, walls: unpackWalls(rec.walls) });
  R.steps = []; R.mine = []; R.fixed = null;                          // mine: the steps where your seat had a choice
  R.need = needs(h, rec.seat);
  // The board keeps one size through the whole hand: the most each seat ever needs.
  const seen = () => needs(h, rec.seat).forEach((n, j) => { const m = R.need[j]; m.d = Math.max(m.d, n.d); m.c = Math.max(m.c, n.c); if (n.m.length >= m.m.length) [m.m, m.up] = [n.m, n.up]; });
  for (let i = 0; h.phase !== 'end' && i < moves.length;) { if (h.deciders().includes(rec.seat) && h.options[rec.seat].length > 1) R.mine.push(R.steps.length); const c = {}; for (const p of h.deciders()) c[p] = moves[i++]; R.steps.push(c); h.step(c); seen(); }
  R.k = Math.min(R.k, R.steps.length);
  if (R.line === 'real') R.beaten = !!h.beaten?.includes(rec.seat);
}
function stateAt(k) {
  const h = new Hand(rules, { quan: R.rec.quan, walls: unpackWalls(R.rec.walls) });
  for (let i = 0; i < k; i++) h.step(R.steps[i]);
  return h;
}
function actName(a, h) {
  const d = decode(a);
  if (d.k === 'pass') return '見送り';
  if (d.k === 'hu') return '和了';
  if (d.k === 'play') return tile(d.tile) + '切り';
  if (d.k === 'chi') return '吃' + tile(d.tile - 1) + tile(d.tile) + tile(d.tile + 1);
  return CALL[d.k] + tile(d.tile);
}
const progress = rec => `<div class="bar"><i id="anp" data-id="${esc(rec.id)}" style="width:${(analysing.get(rec.id)?.p ?? 0) * 100}%"></i></div>`;
const rk = x => x == null ? '–' : x < 0.0005 ? '0%' : x < 0.0995 ? (x * 100).toFixed(1) + '%' : (x * 100).toFixed(0) + '%';
const short = x => x == null ? '' : x < 0.0005 ? '0%' : x < 0.0095 ? (x * 100).toFixed(1) + '%' : Math.round(x * 100) + '%';
const hot = x => x >= 0.08 ? 'r3' : x >= 0.03 ? 'r2' : '';
/** The discard whose callers are shown on the table: yours, until another tile or row is tapped. */
function pickOf(x) {
  if (R.pick?.k === R.k) return R.pick.t;
  const a = [x.a, ...x.t.map(y => y[0])].find(a => a >= A.PLAY && a < A.CHI);
  return a == null ? null : a - A.PLAY;
}
const sum = l => l.reduce((a, b) => a + b, 0), whole = p => Math.round(p * 100) + '%';
/** What stands beside each other seat in the middle of the table, by position from you. */
function takes(x) {
  const t = x?.m ? pickOf(x) : null, c = t == null ? null : callsOf(x, t);
  if (!c) return {};
  const side = (peng, gang) => ['ポン' + whole(peng), ...(gang >= 0.01 ? ['カン' + whole(gang)] : [])];
  return { 1: [...(t < 27 ? ['チー' + whole(c[0])] : []), ...side(c[1], c[2])], 2: side(c[3], c[4]), 3: side(c[5], c[6]) };
}
function opinion(h) {
  const { rec, k, line } = R, me = rec.seat;
  if (h.phase === 'end') {
    const s = rec.an && summary(rec.an), x = rec.result.scores[me], own = rec.an?.shadow, y = own?.result.scores[me];
    return `<div class="row between"><b>${line === 'real' ? outcome({ ...rec, result: h.result }) + (R.beaten ? '(頭ハネ)' : '') : 'kdensが打った結果: ' + outcome({ ...rec, result: h.result })}</b><button data-do="fansheet">点数の内訳</button></div>
      ${s ? `<p>${s.n ? `kdensと一致 ${s.match} / ${s.n}手・大差 ${s.far}手` : '選択の余地がない局でした'}</p><p class="num">実際の対局の${WHO[0]}: ${outcome(rec)}${R.beaten ? '(頭ハネ)' : ''} <b class="${cls(x)}">${sign(x)}</b>${own ? `<br>${WHO[0]}の席をkdensが打つと: ${outcome({ ...rec, result: own.result })} <b class="${cls(y)}">${sign(y)}</b>` : ''}</p>${reviewed(rec) ? '' : progress(rec)}` : ''}`;
  }
  if (line !== 'real') return `<p class="soft">${WHO[0]}の席もkdensが打った場合の進行です。</p>`;
  if (!rec.an) return `<p>kdensが検討しています…</p>${loadingAI()}${progress(rec)}<p class="small soft">この間も牌譜は再生できます。</p>`;
  const x = rec.an.d.find(d => d.k === k);
  if (!x) return `<p class="soft">${h.phase === 'self' && h.turn !== me ? WHO[(h.turn - me + 4) % 4] + 'の番です。' : WHO[0] + 'の選択はありません。'}「次の判断」で${WATCH ? WHO[0] : '自分'}の次の選択に、「次のズレ」でkdensと違う手に飛べます。</p>`;
  const list = x.t.slice(0, F.land ? 4 : 5).filter(([, p], i) => i < 3 || p >= 0.005), top = list[0][1];
  if (!list.some(([a]) => a === x.a)) { if (F.land) list.length = Math.min(3, list.length); list.push([x.a, x.p]); }
  const g = grade(x), cuts = list.map(([a]) => decode(a)).filter(d => d.k === 'play').map(d => d.tile), notes = ahead(h, me, cuts.map(t => { const r = h.hands[me].slice(); r.splice(r.indexOf(t), 1); return r; }));
  return `<div class="cand head"><span class="what"><i class="sq"></i><u class="wn">${WHO[0]}</u>: <span class="grade g-${g}">${GR[g]}</span></span><small></small><span class="pk">kdens</span><em>${x.w || x.c ? '和了率' : ''}</em><em>${x.r || x.q ? '放銃率' : ''}</em>${F.land ? '' : `<em>${x.m ? '鳴かれ' : ''}</em>`}</div>` + list.map(([a, p]) => {
    const d = decode(a);
    let note = '', taken = null, rr = robOf(x, a), est = null;
    if (d.k === 'play') { const l = notes?.[cuts.indexOf(d.tile)], all = l?.length ? inWall(l) : null; if (l?.length) note = F.land ? `待ち${sum(l.map(w => w[1]))}枚${all == null ? '' : `・山に約${all}枚`}` : `待ち${sum(l.map(w => w[1]))}${all == null ? '' : ' 山' + all}`; rr = riskOf(x, d.tile); taken = callsOf(x, d.tile); }
    if (x.w || x.c) { est = valueOf(x, a); if (est[1] == null) est = null; }
    if (taken) taken = whole(sum(taken));
    return `<div class="cand ${a === x.a ? 'mine' : ''} ${taken && d.tile === pickOf(x) ? 'pick' : ''}" ${taken ? `data-pick="${d.tile}"` : ''}><span class="what">${actName(a, h)}</span><small>${note}${taken && F.land ? `<span>鳴かれ ${taken}</span>` : ''}</small><span class="pk"><i style="width:${p * 100}%"></i><b>${(p * 100).toFixed(p < 0.0995 ? 1 : 0)}%</b></span><em class="wr">${est ? rk(est[0]) : ''}</em><em class="${hot(rr)}">${rr == null ? '' : rk(rr)}</em>${F.land ? '' : `<em class="tk">${taken ?? ''}</em>`}</div>`;
  }).join('') + (R.fixed?.small && x.m ? `<p class="small tks">${Object.entries(takes(x)).map(([j, l]) => `<span>${WHO[j]} <b>${l.join(' ')}</b></span>`).join('')}</p>` : '') + (reviewed(rec) ? '' : `<p class="small soft">和了率・放銃率を計算しています…</p>${loadingAI()}${progress(rec)}`);
}
function drawReviewState() {
  const h = stateAt(R.k), me = R.rec.seat, area = $('.play-area');
  board(area.children[0], h, me, { open: R.open, need: R.need, fixed: R.fixed ??= {}, takes: takes(R.line === 'real' ? R.rec.an?.d.find(d => d.k === R.k) : null) });
  patch({ children: [area.children[1], $('.op')] }, [myMelds(h, me) + handRow(h, me, false, R.line === 'real' ? R.rec.an?.d.find(d => d.k === R.k) : null), opinion(h)]);
  $('#seek').value = R.k;
  const miss = R.line === 'real' && R.rec.an ? R.rec.an.d.filter(x => grade(x) !== 'match').map(x => x.k) : null, i = miss?.indexOf(R.k);
  $('#whereat').textContent = !miss ? '' : i >= 0 ? `ズレ ${i + 1}/${miss.length}` : `ズレ ${miss.length}手`;
}
function drawReview() {
  if (!R) return go('records');
  sel = null;
  const dis = R.rec.an && R.line === 'real' ? '' : 'disabled';
  app.innerHTML = `<div class="review"><div class="side"><div class="top"><button data-do="back">戻る</button><span class="grow small num" id="whereat"></span><button data-do="reopen">${R.open ? '手牌を隠す' : '全員の手牌'}</button><button data-do="turn">${document.body.classList.contains('land') ? '縦に' : '横に'}</button><button data-do="recmenu" aria-label="この牌譜の操作">操作</button></div>
    ${R.rec.an?.shadow ? `<div class="seg"><button data-line="real" aria-pressed="${R.line === 'real'}"><u class="wn">${WHO[0]}</u>の局</button><button data-line="ai" aria-pressed="${R.line === 'ai'}">kdensが打ったら</button></div>` : '<div></div>'}
    <div class="op" style="order:2"></div>
    <div class="track" style="order:3">${dis ? '' : `<svg aria-hidden="true">${R.rec.an.d.map(x => [x.k, grade(x)]).filter(x => x[1] !== 'match').map(([k, g]) => `<rect class="k-${g}" x="${(k / (R.steps.length || 1) * 100).toFixed(2)}%" width="3" height="7" rx="1"/>`).join('')}</svg>`}<input type="range" id="seek" min="0" max="${R.steps.length}" value="${R.k}" aria-label="手順"></div>
    <div class="ctl" style="order:4"><button data-jump="-1" ${dis}>前の<br>ズレ</button><button data-own="-1">前の<br>判断</button><button data-step="-1">戻す</button><button data-step="1">進める</button><button data-own="1">次の<br>判断</button><button data-jump="1" ${dis}>次の<br>ズレ</button></div></div>
    <div class="play-area" style="order:1">${BOARD}<div class="hand"></div></div></div>`;
  drawReviewState();
}
/** To your next or previous choice: a discard, a win, or a tile you could have called. */
function toOwn(dir) {
  const k = dir > 0 ? R.mine.find(x => x > R.k) : R.mine.filter(x => x < R.k).pop();
  if (k == null) return toast(dir > 0 ? 'この先に判断はありません' : 'これより前に判断はありません');
  R.k = k; hush(); drawReviewState();
}
function jump(dir, quiet) {
  const miss = R.rec.an.d.filter(x => grade(x) !== 'match').map(x => x.k), k = dir > 0 ? miss.find(x => x > R.k) ?? (quiet ? miss[0] : undefined) : miss.filter(x => x < R.k).pop();
  if (k == null) return quiet ? undefined : toast(miss.length ? 'この先にkdensと違う手はありません' : '全手がkdensと一致しています');
  R.k = k; hush(); drawReviewState();
}

// ---------- stats ----------
const nice = (lo, hi) => { const s = (hi - lo) / 4 || 1, m = 10 ** Math.floor(Math.log10(s)), st = [1, 2, 5, 10].map(x => x * m).find(x => x >= s), out = []; for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) out.push(v); return out; };
function lineChart(el, series, label) {
  const W = el.clientWidth, H = 200, l = 40, r = 58, t = 10, b = 22, n = series[0].v.length;
  if (!W) return;
  const all = series.flatMap(s => s.v).concat(0), lo = Math.min(...all), hi = Math.max(...all, lo + 10), x = i => l + (W - l - r) * (n < 1 ? 0 : i / n), y = v => t + (H - t - b) * (1 - (v - lo) / (hi - lo));
  const ends = series.map(s => ({ ...s, y: y(s.v[n - 1]) })).sort((a, b) => a.y - b.y);
  if (ends[1] && ends[1].y - ends[0].y < 15) { const m = (ends[0].y + ends[1].y) / 2; ends[0].y = m - 8; ends[1].y = m + 8; }
  el.innerHTML = nice(lo, hi).map(v => `<path d="M${l} ${y(v)}H${W - r}" stroke="${v ? '#174f4b' : '#5b8f88'}"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')
    + series.map(s => `<path d="M${x(0)} ${y(0)}${s.v.map((v, i) => `L${x(i + 1).toFixed(1)} ${y(v).toFixed(1)}`).join('')}" fill="none" stroke="${s.c}" stroke-width="2" stroke-linejoin="round"/>`).join('')
    + ends.map(s => `<circle cx="${x(n)}" cy="${y(s.v[n - 1])}" r="4" fill="${s.c}" stroke="#072f2d" stroke-width="2"/><text x="${x(n) + 9}" y="${s.y + 4}" style="fill:#f7f2e4">${sign(s.v[n - 1])}</text>`).join('')
    + `<text x="${W - r}" y="${H - 4}" text-anchor="end">${n}局</text><g class="tip"></g>`;
  const tip = el.querySelector('.tip');
  el.onpointermove = el.onpointerdown = e => {
    const i = Math.max(1, Math.min(n, Math.round((e.clientX - el.getBoundingClientRect().left - l) / (W - l - r) * n))), left = x(i) > W / 2;
    tip.innerHTML = `<path d="M${x(i)} ${t}V${H - b}" stroke="#f7f2e4" stroke-dasharray="2 3"/><text x="${x(i) + (left ? -8 : 8)}" y="${t + 12}" text-anchor="${left ? 'end' : 'start'}" style="fill:#f7f2e4;paint-order:stroke;stroke:#072f2d;stroke-width:4px">${i}局目 ${series.map(s => (series.length > 1 ? s.name + ' ' : '') + sign(s.v[i - 1])).join(' / ')}</text>`;
  };
  el.onpointerleave = () => { tip.innerHTML = ''; };
  el.setAttribute('aria-label', label);
}
const wci = w => w.lo == null ? '' : `${(w.lo * 100).toFixed(0)}–${(w.hi * 100).toFixed(0)}%`;
const WHOIS = { you: 'あなたの方が強いと言えます', 'you?': 'あなたがやや優勢です', even: 'ほぼ互角です', open: 'まだどちらとも言えません', 'ai?': 'kdensがやや優勢です', ai: 'kdensの方が強いと言えます', none: '判定にはまだ局数が足りません' };
const fold = (title, body) => `<details class="fold"><summary>${title}</summary><div>${body}</div></details>`;
/** One block: a heading, the answer in a sentence, the picture, and everything for those who want to know more behind a line. */
const block = (title, say, body = '', more = '', name = 'くわしく') => `<section><h2>${title}</h2>${say ? `<p class="say">${say}</p>` : ''}${body}${more ? fold(name, more) : ''}</section>`;
const soft = t => `<p class="small soft">${t}</p>`;
const verdict = e => e.level === 'none' ? e.n < 20 ? `強さの判定は20局からです(いま${e.n}局)。` : 'まだkdensとの差がありません。' : `<b>${WHOIS[e.level]}。</b>1局あたりの差の推定は${sign(e.mean, 1)}点です(95%の範囲 ${sign(e.lo, 1)}〜${sign(e.hi, 1)}点)。`;
function strength(s) {
  const e = s.edge, left = e.need && e.level !== 'you' && e.level !== 'ai' ? e.need - e.n : 0, share = (n, w) => `<tr><td>${n}${badge(w.level)}</td><td>${pct(w.r)}<small>${wci(w)}</small></td><td>25%</td></tr>`;
  return block('kdensと比べた強さ', verdict(e), e.level === 'none' ? '' : `<div class="odds" role="img" aria-label="あなたの方が強い確率 ${pct(e.p)}"><i style="flex:${e.p}"></i><i class="ai" style="flex:${1 - e.p}"></i></div><div class="row between small"><span>あなたの方が強い確率 <b class="num">${e.p > 0.999 ? '99.9%以上' : e.p < 0.001 ? '0.1%未満' : pct(e.p)}</b></span><span class="soft">kdens</span></div>
    ${forest([{ name: 'あなたの強さ', sub: '右ほど強い。0がkdensと互角', est: e.mean, lo: e.lo, hi: e.hi }], 1, '点')}${left > 0 ? `<p class="small">今の推定どおりの差なら、はっきりするまであと約${left > 20000 ? '2万局以上' : left.toLocaleString() + '局'}です。</p>` : ''}`,
    `<table><thead><tr><th>4人の中の割合</th><th>あなた</th><th>互角なら</th></tr></thead><tbody>${share('全和了のうち', s.share.win)}${share('全放銃のうち', s.share.lose)}</tbody></table>
    ${soft(`${e.luck ? `同じ牌山でkdensが打った点数を使い、配牌とツモの運を差し引いています(検討済み${e.n}局、ばらつき${Math.round(e.saved * 100)}%減)。` : '点数だけからの判定です。牌譜を検討すると、牌の運を差し引いて早く判定できます。'}そのままの平均は${sign(e.raw, 1)}点です。少ない局数の大きな差はほとんどが運なので、控えめに推定しています。`)}${soft('「強いと言えます」は、確率が99%以上で、しかも何度成績を見ても間違えにくい判定に通ったときだけ出します。95%の範囲が±2点に収まれば「互角」とします。')}`);
}
/** Each win counted once, under its dearest fan: these shares add up to 100%. */
function mainFans(recs) {
  const by = new Map();
  for (const h of recs) if (h.result.type !== 'draw') { const f = h.result.fans.reduce((a, b) => FAN_PT[b[0]] > FAN_PT[a[0]] ? b : a)[0]; if (!by.has(f)) by.set(f, { id: f, me: 0, ai: 0, p: 1 }); by.get(f)[h.result.winner === h.seat ? 'me' : 'ai']++; }
  return [...by.values()];
}
function fanSection(s, recs) {
  const main = fanMode === 'main', mine = f => s.wins ? f.me / s.wins : 0, its = f => s.aiWins ? f.ai / s.aiWins : 0;
  const list = (main ? mainFans(recs) : s.fans.filter(f => FAN_PT[f.id] >= fanMin)).sort((a, b) => mine(b) + its(b) - mine(a) - its(a)), k = list.length;
  const top = Math.max(...list.map(f => Math.max(mine(f), its(f))), 1e-9), bar = (v, c) => `<span class="fb"><i class="${c}" style="width:${v / top * 100}%"></i></span>`;
  const cell = (n, all, c) => `<span>${all ? pct(n / all) : '–'}<small>${n}/${all}</small>${bar(all ? n / all : 0, c)}</span>`;
  return `<section id="fans"><h2>和了したときの役の割合</h2>
    <div class="seg">${[['in', '役が付いた割合'], ['main', '一番高い役で分類']].map(([v, n]) => `<button data-fanmode="${v}" aria-pressed="${fanMode === v}">${n}</button>`).join('')}</div>
    ${main ? '' : `<div class="seg">${[[6, '6番以上'], [2, '2番以上'], [1, 'すべて']].map(([v, n]) => `<button data-fan="${v}" aria-pressed="${fanMin === v}">${n}</button>`).join('')}</div>`}
    ${main || !s.fans.length ? '' : `<p class="say">${fanText(s)}</p>`}${k ? `<div class="fr head"><span>役</span><span>あなたの<br>全${s.wins}和了のうち</span><span>AI3人の<br>全${s.aiWins}和了のうち</span></div>${list.map((f, i) => `<div class="fr" ${i < 12 || fanAll ? '' : 'hidden'}><span>${FAN_JP[f.id]}<small>${FAN_PT[f.id]}番</small>${main ? '' : `<small class="ref">大会のkdens ${pct((REF.fans[f.id] || 0) / REF.wins)}</small>`}${!main && (f.level === 'sure' || f.level === 'hint') ? `<small class="sig">${mine(f) > its(f) ? 'あなたが多い' : 'kdensが多い'}${badge(f.level)}</small>` : ''}</span>${cell(f.me, s.wins, '')}${cell(f.ai, s.aiWins, 'ai')}</div>`).join('')}${k > 12 && !fanAll ? `<button data-do="fanall">残り${k - 12}役も表示</button>` : ''}
    ${fold('数え方', `<p class="small soft">${main ? '1回の和了を、付いた役のうち一番番数の高いもの1つに数えます。足すと100%です。' : `その役が付いた和了の数を、全和了の数で割っています。AIは3人の和了をすべて合わせて計算します。1回の和了に複数の役が付くので、足すと100%を超えます。「大会のkdens」はIJCAI 2026決勝でのkdens3の${REF.wins.toLocaleString()}和了から計算した値で、対戦相手は違いますが、回数が多い分だけ正確です。`}</p>`)}` : '<p class="soft">まだ和了がありません。</p>'}</section>`;
}
const SOFT = '<p class="soft">牌譜を検討すると表示されます。</p>';
const wait = id => `<div id="${id}" class="late"><p class="soft">集計中…</p></div>`;
const num = (x, d, u = '') => x == null ? '–' : x.toFixed(d) + u;
const lim = xs => Math.max(4, ...xs.map(Math.abs)) * 1.05;
const range1 = (d, m) => { const at = v => 50 + v / m * 50; return `<div class="range"><i class="zero"></i>${d.lo == null ? '' : `<i class="ci" style="left:${at(d.lo)}%;width:${at(d.hi) - at(d.lo)}%"></i>`}<i class="dot" style="left:${at(d.mean)}%"></i></div>`; };
function flowSection(recs) {
  const f = flow(recs), t = top2(f), sum = k => f.reduce((a, x) => a + x[k], 0);
  return block('点差が生まれた所', t.length ? t.map(x => `<b>${x.name}</b>で1局あたり${sign(x.diff, 1)}点${badge(x.level)}`).join('、') + '。' : 'どこで差がついたかは、まだ分かりません。', forest(f.map(x => ({ name: x.name, est: x.diff, lo: x.lo, hi: x.hi, level: x.level })), 1, '点'),
    `<table><thead><tr><th>1局あたりの点</th><th>あなた</th><th>kdens</th><th>差</th></tr></thead><tbody>${f.map(x => `<tr><td>${x.name}</td><td>${sign(x.me, 1)}<small>${pct(x.meRate)}</small></td><td>${sign(x.ai, 1)}<small>${pct(x.aiRate)}</small></td><td>${sign(x.diff, 1)}</td></tr>`).join('')}<tr><td><b>合計</b></td><td>${sign(sum('me'), 1)}</td><td>${sign(sum('ai'), 1)}</td><td>${sign(sum('diff'), 1)}</td></tr></tbody></table>${soft('小さい字は起きた割合です。kdensは同卓した3人の平均。足すと1局平均とぴったり一致します。')}`, '数字の表');
}
function luckSection(recs) {
  const l = luck(recs);
  if (!l) return `<section><h2>運はどれくらい良かったか</h2>${recs.some(h => h.an) ? '<p class="soft">検討済みの局が10局以上になると表示されます。</p>' : SOFT}</section>`;
  const row = (n, o, u) => o.n < 10 ? '' : `<tr><td>${n}</td><td>${o.e.toFixed(1)}回</td><td>${o.k}回</td><td>${Math.abs(o.z) < 1.96 ? '見込みどおり' : o.k > o.e ? '見込みより多い' : '見込みより少ない'}<small>±${(1.96 * Math.sqrt(o.v)).toFixed(1)}回は普通</small></td></tr>`;
  const t = l.top, rows = row('和了<small>6巡目の見込みから</small>', l.win) + row('放銃<small>切った牌の危険度から</small>', l.hit);
  return block('運はどれくらい良かったか', `配牌とツモの良さは1局あたり${sign(l.deal.mean, 1)}点分で、${t <= 0.5 ? `運の良い方から<b>${Math.max(1, Math.round(t * 100))}%</b>` : `運の悪い方から<b>${Math.max(1, Math.round((1 - t) * 100))}%</b>`}に入ります。`, '', `${rows ? `<table><thead><tr><th>途中からの運</th><th>見込み</th><th>実際</th><th>判定</th></tr></thead><tbody>${rows}</tbody></table>` : ''}${soft(`同じ牌山であなたの席をkdensが打った点数で測ります。運が普通なら平均0点です(検討済み${l.deal.n}局)。見込みは1局ごとの確率を足したもので、和了が見込みより多いのは、6巡目以降の引きか打ち方が良かったことを示します。`)}`);
}
function growthSection(recs) {
  const g = growth(recs);
  if (!g.parts) return block('上達しているか', `40局から判定します(いま${g.n}局)。`);
  const m = lim(g.parts.flatMap(p => [p.lo, p.hi])), ok = g.level === 'sure' || g.level === 'hint';
  return block('上達しているか', `${ok ? `<b>${g.diff > 0 ? '上達している' : '前より成績が落ちている'}${g.level === 'sure' ? 'と言えます' : 'ようです'}。</b>${badge(g.level)}` : 'はっきりした変化は、まだ見つかっていません。'}後半は前半より1局あたり${sign(g.diff, 1)}点です(95%の範囲 ${sign(g.lo, 1)}〜${sign(g.hi, 1)}点)。`,
    `<div class="spans">${g.parts.map(p => `<span>${p.a}〜${p.b}局</span>${range1(p, m)}<em>${sign(p.mean, 1)}</em>`).join('')}</div>`, soft(`点は1局平均、帯は95%の範囲、縦線が0点です。${g.luck ? '同じ牌でkdensが打った点数を使い、牌の運を差し引いています。' : '牌の運は差し引いていません。検討済みの局が6割以上になると合計ます。'}`));
}
/** Cumulative share by own turn, in percent. */
function paceChart(el, [me, ai], label) {
  const W = el.clientWidth, H = 170, l = 38, r = 64, t = 10, b = 24, n = me.length - 1;
  if (!W) return;
  const hi = Math.max(...me, ...ai, 5), x = i => l + (W - l - r) * i / n, y = v => t + (H - t - b) * (1 - v / hi), end = [[me, '#e8743b', 'あなた'], [ai, '#3f94e0', 'kdens']].map(([v, c, name]) => ({ v, c, name, y: y(v[n]) })).sort((p, q) => p.y - q.y);
  if (end[1].y - end[0].y < 15) { const m = (end[0].y + end[1].y) / 2; end[0].y = m - 8; end[1].y = m + 8; }
  el.innerHTML = nice(0, hi).map(v => `<path d="M${l} ${y(v)}H${W - r}" stroke="${v ? '#174f4b' : '#5b8f88'}"/><text x="${l - 5}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('') + [5, 10, 15, 20].map(i => `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${i}巡</text>`).join('')
    + end.map(s => `<path d="${s.v.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')}" fill="none" stroke="${s.c}" stroke-width="2" stroke-linejoin="round"/><text x="${x(n) + 6}" y="${s.y + 4}" style="fill:#f7f2e4">${s.name}</text>`).join('') + '<g class="tip"></g>';
  const tip = el.querySelector('.tip');
  el.onpointermove = el.onpointerdown = e => { const i = Math.max(1, Math.min(n, Math.round((e.clientX - el.getBoundingClientRect().left - l) / (W - l - r) * n))), left = x(i) > W / 2; tip.innerHTML = `<path d="M${x(i)} ${t}V${H - b}" stroke="#f7f2e4" stroke-dasharray="2 3"/><text x="${x(i) + (left ? -8 : 8)}" y="${t + 10}" text-anchor="${left ? 'end' : 'start'}" style="fill:#f7f2e4;paint-order:stroke;stroke:#072f2d;stroke-width:4px">${i}巡目まで あなた${me[i].toFixed(0)}% / kdens${ai[i].toFixed(0)}%</text>`; };
  el.onpointerleave = () => { tip.innerHTML = ''; };
  el.setAttribute('aria-label', label);
}
const KEY = legend('あなた', 'kdens(3人の平均)');
function groupTable(title, rows) {
  const c = x => `<td>${x.n ? pct(x.win.r) : '–'}<small>${pct(x.share)}の局</small></td><td>${x.n ? sign(x.score.mean, 1) : '–'}</td>`;
  return `<table class="two"><thead><tr><th>${title}</th><th>あなた<br>和了率</th><th>平均点</th><th>kdens<br>和了率</th><th>平均点</th></tr></thead><tbody>${rows.map(g => `<tr><td>${g.name}</td>${c(g.me)}${c(g.ai)}</tr>`).join('')}</tbody></table>`;
}
const differs = x => `<b>${x.name}</b>がkdensより${x.kind === 'm' && x.name.includes('巡目') ? x.diff > 0 ? '遅い' : '早い' : x.name === '平均副露数' ? x.diff > 0 ? '多い' : '少ない' : x.diff > 0 ? '高い' : '低い'}(${val(x, x.me)}、kdensは${val(x, x.ai)})${x.good ? (x.diff > 0) === (x.good > 0) ? '。良い点です' : '。直したい点です' : ''}${badge(x.level)}`;
const list = (l, none) => l.length ? `<ul class="say">${l.map(x => `<li>${x}</li>`).join('')}</ul>` : `<p class="say">${none}</p>`;
const NOTYET = n => n < 20 ? `20局から判定します(いま${n}局)。` : 'kdensとの違いは、まだ見つかっていません。';
/** Comparing takes a moment, and both the summary and the page of its own need it. */
const styles = new Map(), compared = recs => { const k = recs.length + recs[0].id + recs.at(-1).id; if (!styles.has(k)) { styles.clear(); styles.set(k, compare(rules, recs)); } return styles.get(k); };
let learnt = null;
/** Replays new hands a few at a time, so the page stays responsive; the file with the estimates is the one the reviews use. */
async function look(el, recs) {
  learnt ??= fetch(new URL('../estimates.bin?v=2', import.meta.url)).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(b => setModels(new Models(b))).catch(() => { learnt = null; });
  await learnt; let t = performance.now();
  for (const [i, h] of recs.entries()) { if (factCache.has(h.id)) continue; facts(rules, h); if (performance.now() - t > 40) { if (!el.isConnected) return false; el.innerHTML = `<p class="soft">集計中… ${Math.round(i / recs.length * 100)}%</p>`; await new Promise(r => setTimeout(r)); t = performance.now(); } }
  return el.isConnected;
}
function styleView(recs) {
  const m = compared(recs), out = x => x.kind === 'r' ? 100 : 1, d = x => x.kind === 'r' ? 1 : x.d;
  $('#found').innerHTML = list(top2(m).map(differs), NOTYET(recs.length)) + sorted(m.map(x => styleRow(x, 'kdens')), l => forest(l, 0, '%'));
  $('#table').innerHTML = `<table class="tight"><thead><tr><th>項目</th><th>あなた</th><th>kdens</th><th>差と95%の範囲</th></tr></thead><tbody>${m.map(x => `<tr><td>${x.name}</td><td>${val(x, x.me)}<small>${x.meN}回</small></td><td>${val(x, x.ai)}<small>${x.aiN}回</small></td><td>${x.diff == null ? '–' : sign(x.diff * out(x), d(x))}<small>${x.se && x.p != null ? `${sign(x.lo * out(x), d(x))}〜${sign(x.hi * out(x), d(x))}` : ''}</small></td></tr>`).join('')}</tbody></table>`;
  { const [say, body, more] = callParts(byCalls(rules, recs), 'あなた', m); $('#calls').innerHTML = `<p class="say">${say}</p>${body}${fold('くわしい内訳', more)}`; }
  $('#deals').innerHTML = groupTable('配牌', groups(rules, recs, ['3向聴以下', '4向聴', '5向聴以上'], f => f.start <= 3 ? 0 : f.start === 4 ? 1 : 2));
  const [say, body, more] = waitParts(byWaits(rules, recs), 'あなた'); $('#waits').innerHTML = `<p class="say">${say}</p>${body}${fold('平均と数字の表', more)}`;
  const w = pace(rules, recs), y = pace(rules, recs, 'ready'), draw = () => { const a = $('#c3'), b = $('#c4'); if (a) { paceChart(a, w, '和了までの速さ'); paceChart(b, y, '聴牌までの速さ'); } };
  stats.draw = draw; draw();
}
const fanText = s => { const t = top2(s.fans); return t.length ? t.slice(0, 4).map(f => `<b>${FAN_JP[f.id]}</b>がkdensより${f.me / s.wins > f.ai / s.aiWins ? '多い' : '少ない'}${badge(f.level)}`).join('、') + '。' : 'kdensとの違いは、まだ見つかっていません。'; };
function choiceSection(recs, s) {
  if (!s.agree.n) return block('kdensとの一致率', '牌譜を検討すると表示されます。');
  const c = choices(recs), k = c.call, rate = (a, b) => b ? pct(a / b) : '–', w = c.win, t = c.trend, rg = x => x.lo == null ? '' : `${pct(x.lo)}〜${pct(x.hi)}`;
  return `${block('kdensとの一致率', `<b>${pct(s.agree.rate.r)}</b>の手がkdensの本命と同じです(${s.agree.n}手、95%の範囲 ${rg(c.all)})。`, `<div class="figs"><div><b>${rate(...s.agree.kinds.play)}</b><span>打牌など自分の番</span></div><div><b>${rate(...s.agree.kinds.claim)}</b><span>鳴き・ロンの判断</span></div></div>${t ? `<p>${t.level === 'sure' || t.level === 'hint' ? `難しさをそろえて比べると、後半は前半よりkdensに<b>${t.diff > 0 ? '近づいています' : '遠ざかっています'}</b>${badge(t.level)}。` : '前半と後半で、一致率のはっきりした変化はありません。'}</p>` : ''}`,
      `<table><thead><tr><th>自分の番</th><th>一致率</th><th>大差の手</th></tr></thead><tbody>${c.phase.map(p => `<tr><td>${p.name}<small>${p.n}手</small></td><td>${rate(p.same, p.n)}<small>${rg(p)}</small></td><td>${rate(p.far, p.n)}</td></tr>`).join('')}</tbody></table>${soft(`大差の手は、kdensの本命の1割未満しか選ばれない手です(1局あたり${(s.agree.far / s.agree.hands).toFixed(1)}回)。一致率は似ている度合いで、強さそのものではありません。同じ局の手は似るので、範囲は局を単位に計算しています。`)}`)}
    ${k.n ? block('鳴きの判断', `鳴ける場面${k.n}回のうち、あなたは<b>${rate(k.me, k.n)}</b>、kdensなら<b>${rate(k.ai, k.n)}</b>で鳴きます。${k.level === 'sure' || k.level === 'hint' ? `<b>${k.less > k.more ? 'kdensより見送ることが多い' : 'kdensより鳴くことが多い'}</b>です${badge(k.level)}。` : '鳴きの多さに、はっきりした違いはありません。'}`, '', soft(`kdensなら鳴く場面で見送った: ${k.less}回、kdensなら見送る場面で鳴いた: ${k.more}回。${w.n ? `kdensなら和了する場面${w.n}回のうち、和了しなかった: ${w.missed}回。` : ''}`)) : block('鳴きの判断', 'まだ鳴ける場面がありません。')}
    ${c.gaps.length ? `<section><h2>kdensと一番離れた手</h2><div class="gaps">${c.gaps.map(({ h, x }) => `<button data-rec="${esc(h.id)}" data-at="${x.k}"><span>あなた ${actName(x.a)}<small>kdensが選ぶ割合 ${rk(x.p)}</small></span><span>kdens ${actName(x.t[0][0])}<small>${rk(x.t[0][1])}</small></span></button>`).join('')}</div><p class="small soft">押すと、その場面を開きます。</p></section>` : ''}`;
}
function stats() {
  let recs = store.list().sort((a, b) => a.at - b.at);
  if (range !== 'all') recs = recs.slice(-range);
  if (!recs.length) { app.innerHTML = '<div class="page"><h1>成績</h1>' + local() + '<p class="soft">まだ記録がありません。対局すると、累計の収支・和了率・放銃率と、その統計的な確かさがここに出ます。</p><button class="pri" data-tab="home">対局へ</button></div>'; return; }
  const s = compute(recs), D = s.duel, M = s.matches;
  const HOW = fold('「はっきり」「ありそう」の意味', `<ul class="small"><li><b>はっきり</b>: 差があると言えます。たくさんの項目を比べても、1局ごとに何度見ても、間違える確率が5%以下になるよう作っています。</li><li><b>ありそう</b>: いま見る限り差がありそうです。局数が増えると消えることもあります。</li><li><b>ほぼ同じ</b>: 差があっても1割より小さいと言えます。</li><li><b>まだ分からない</b>: 局数が足りないか、偶然で説明できる範囲です。差がないという意味ではありません。</li><li><b>95%の範囲</b>: 本当の値がありそうな幅です。</li></ul><p class="small soft">途中でやめた局は数えません。負けそうな局だけやめると、成績が実際より良く見えます。</p>`);
  const card = (to, title, body) => `<section class="card"><button class="to" data-part="${to}">${title}<span aria-hidden="true">›</span></button>${body}</section>`, T4 = [['1局平均', sign(s.score.mean, 1) + '点', s.score.lo == null ? '' : `${sign(s.score.lo, 1)}〜${sign(s.score.hi, 1)}`], ['和了率', pct(s.win.me.r), wci(s.win.me)], ['放銃率', pct(s.dealin.me.r), wci(s.dealin.me)], ['一致率', s.agree.n ? pct(s.agree.rate.r) : '–', s.agree.n ? 'kdensの本命と同じ手' : '検討すると出ます']];
  const PARTS = {
    sum: () => `<dl class="sums">${T4.map(([k, v, r]) => `<div><dt>${k}</dt><dd>${v}<small>${r}</small></dd></div>`).join('')}</dl>
    <div class="cards">${card('power', '強さ', `<p>${verdict(s.edge)}</p>`)}${card('cost', '損得', wait('scost'))}${card('style', '打ち方', wait('sstyle'))}${card('spots', '課題', wait('sspots'))}${card('fans', '役', `<p>${s.fans.length ? fanText(s) : 'まだ和了がありません。'}</p>`)}</div>${soft('小さい数字は95%の範囲(本当の値がありそうな幅)です。見出しを押すと、くわしく見られます。')}${HOW}`,
    power: () => `${strength(s)}${flowSection(recs)}${growthSection(recs)}
    ${s.agree.hands ? block('同じ牌山でkdensが打った場合との比較', '', `${legend('あなた', 'あなたの席をkdensが打った場合')}<svg class="chart" id="c2" role="img"></svg>`, soft(`検討済み${s.agree.hands}局の累計点です。1局あたりの差は${sign(D.mean, 1)}点${D.lo == null ? '' : `(95%の範囲 ${sign(D.lo, 1)}〜${sign(D.hi, 1)})`}。線の上下の多くは運なので、強さは一番上の判定を見てください。`)) : ''}
    ${luckSection(recs)}
    ${M.n ? block('順位(1局だけの対局を除く)', `${M.n}戦の平均は<b>${M.rank.toFixed(2)}位</b>です(互角なら2.5位)。`, M.ranks.map((k, i) => `<div class="hb"><span>${i + 1}位</span><span class="track"><i style="left:0;width:${k / M.n * 100}%"></i></span><em>${k}回</em></div>`).join(''), soft(`平均標準点は${M.tp.toFixed(2)}点です。標準点は1位から4-2-1-0で、実力が同じなら平均1.75点です。`)) : ''}
    ${(() => { const q = seats(recs); return block('自風ごとの平均点', q && top2([q]).length ? `自風によって成績が違うようです${badge(q.level)}。` : '自風による違いは、見つかっていません。', '', `<table><thead><tr><th>自風</th><th>局数</th><th>平均</th><th>95%の範囲</th></tr></thead><tbody>${s.seats.map((d, i) => `<tr><td>${WIND[i]}</td><td>${d.n}</td><td>${sign(d.mean, 1)}</td><td>${d.lo == null ? '–' : `${sign(d.lo, 0)}〜${sign(d.hi, 0)}`}</td></tr>`).join('')}</tbody></table>`, '数字の表'); })()}${HOW}`,
    style: () => `<section><h2>kdensとの違い</h2>${wait('found')}<p class="small soft">グラフは、同じ卓のkdens 3人の平均より何%多いか・少ないかです。帯は95%の範囲です。</p>${fold('数字の表', `${wait('table')}${soft(`流局率は${pct(s.draw.r)}。聴牌は役が8番に足りない形も含みます。「あなた」を同卓の4人からくじで選び直す計算を1,000回以上くり返し、実際の差がどれだけ珍しいかで判定しています。`)}`)}</section>
    <section><h2>副露</h2>${wait('calls')}</section>
    <section><h2>和了までの速さ</h2><p class="say">その巡目までに和了した局の割合です。</p>${KEY}<svg class="chart low" id="c3" role="img"></svg></section>
    <section><h2>聴牌までの速さ</h2><p class="say">その巡目までに聴牌した局の割合です。</p>${KEY}<svg class="chart low" id="c4" role="img"></svg></section>
    <section><h2>待ち枚数と和了率</h2>${wait('waits')}</section>
    <section><h2>場面ごとの結果</h2>${fold('配牌の良さと結果', `${wait('deals')}${soft('配られた13枚の向聴数です(役は考えません)。同じ良さの配牌どうしで比べられます。')}`)}</section>${HOW}`,
    fans: () => `${fanSection(s, recs)}
    ${s.wins + s.aiWins ? block('和了の大きさ', '和了したときの番数の割合です。', bars(s.bands.map(b => ({ name: b.b > 99 ? b.a + '番以上' : `${b.a}〜${b.b}番`, a: s.wins ? b.me / s.wins : 0, b: s.aiWins ? b.ai / s.aiWins : 0, ta: s.wins ? pct(b.me / s.wins) : '–', tb: s.aiWins ? pct(b.ai / s.aiWins) : '–' })), 'あなた')) : ''}${HOW}`,
    spots: () => wait('spots'),
    cost: () => `${wait('cost')}${HOW}`,
    review: () => `${choiceSection(recs, s)}${HOW}`,
  };
  app.innerHTML = `<div class="page"><div class="lead"><div class="row between"><h1>累計 <span class="num ${cls(s.total)}">${sign(s.total)}</span></h1>
      <div class="seg" style="flex:1 1 250px;max-width:320px">${[['all', '全部'], [100, '直近100'], [30, '直近30']].map(([v, n]) => `<button data-range="${v}" aria-pressed="${String(range) === String(v)}">${n}</button>`).join('')}</div></div>
      <p>${s.n}局、1局平均 ${sign(s.score.mean, 1)}点</p>${part === 'sum' ? '<svg class="chart" id="c1" role="img"></svg>' : ''}</div>
    ${local()}<div class="seg parts" role="group" aria-label="成績の種類">${[['sum', 'まとめ'], ['power', '強さ'], ['cost', '損得'], ['style', '打ち方'], ['spots', '課題'], ['fans', '役'], ['review', '検討']].map(([v, n]) => `<button data-part="${v}" aria-pressed="${part === v}">${n}</button>`).join('')}</div>
    ${PARTS[part]()}</div>`;
  stats.draw = part === 'power' || part === 'sum' ? () => { const a = $('#c1'), b = $('#c2'); if (a) lineChart(a, [{ v: s.curve, c: '#ff9a63', name: '累計' }], '累計点の推移'); if (b) lineChart(b, [{ v: D.me, c: '#e8743b', name: 'あなた' }, { v: D.ai, c: '#3f94e0', name: 'kdens' }], '同じ牌山での累計点の比較'); } : null;
  if (part === 'sum') { const el = $('#sstyle'); setTimeout(async () => { if (!await look(el, recs)) return; el.innerHTML = list(top2(compared(recs)).slice(0, 4).map(differs), NOTYET(recs.length)); spotsLater($('#scost'), recs, costShort).then(() => spotsLater($('#sspots'), recs, spotsShort)); }, 30); }
  if (part === 'cost') { const el = $('#cost'); setTimeout(() => { spotsLater(el, recs, costView); }, 30); }
  if (part === 'spots') { const el = $('#spots'); setTimeout(() => { spotsLater(el, recs); }, 30); }
  if (part === 'style') { const el = $('#found'); setTimeout(async () => { if (await look(el, recs)) styleView(recs); }, 30); }   // replays every hand, so after the page is on screen
  stats.ro?.disconnect(); stats.ro = new ResizeObserver(() => stats.draw?.()); stats.ro.observe($('.lead')); stats.draw?.();
}
/** Replays the hands a few at a time, so the page stays responsive. */
const SPOT_MAX = 500;
async function spotsLater(el, recs, view = spotsView) {
  if (!el) return;
  const hs = recs.filter(h => h.an).slice(-SPOT_MAX);
  for (let i = 0, t = performance.now(); i < hs.length; i++) {
    spots(rules, hs[i]);
    if (performance.now() - t > 40) { el.innerHTML = `<p class="soft">集計中… ${Math.round(i / hs.length * 100)}%</p>`; await new Promise(r => setTimeout(r)); t = performance.now(); if (!el.isConnected) return; }
  }
  if (el.isConnected) el.innerHTML = view(recs);
}
const caseBtn = ({ h, r }, fan) => { const f = fan && r.diff?.far[AIMS.indexOf(fan)], left = f && (f[0] < 50 ? `${FAN_JP[fan]}まで: kdensの手はあと${f[0]}枚、あなたは${f[1] < 50 ? `あと${f[1]}枚` : '不可能に'}` : ''); return `<button data-rec="${esc(h.id)}" data-at="${r.k}"><span>あなた ${actName(r.act)}<small>kdensが選ぶ割合 ${rk(r.p)}</small></span><span>kdens ${actName(r.best)}<small>${rk(r.top)}</small></span>${left ? `<small class="wide">${left}</small>` : ''}</button>`; };
const lossCases = (l, way) => l.length ? `<h4>${way === 'bad' ? '損が大きかった場面' : '得が大きかった場面'}</h4><div class="gaps">${l.map(({ h, r }) => `<button data-rec="${esc(h.id)}" data-at="${r.k}"><span>あなた ${actName(r.act)}<small>${r.turn + 1}巡目</small></span><span>kdens ${actName(r.best)}<small class="${way}">${sg(-r.loss)}点</small></span></button>`).join('')}</div>` : '';
const cases = (l, fan) => l.length ? `<div class="gaps">${l.map(c => caseBtn(c, fan)).join('')}</div>` : '';
const habitName = (o, dir = o.dir) => o.fan ? dir > 0 ? `${aim(o.fan)}をもっと見る` : `${aim(o.fan)}にこだわりすぎ` : HABITS[o.i][dir > 0 ? 'more' : 'less'][0];
const aim = f => f === 34 ? '全不靠・組合龍' : f === 49 ? '混一色・清一色' : FAN_JP[f];
function costShort(recs) {
  const hs = recs.filter(h => h.an).slice(-SPOT_MAX); if (!hs.length) return '<p>牌譜を検討すると出ます。</p>';
  const C = cost(rules, hs, h => h); return costText(C) ? `<p>${costText(C)}</p>${list(top2(C.kinds).sort((a, b) => Math.abs(b.me) - Math.abs(a.me)).slice(0, 3).map(o => `<b>${o.name}</b> 100局で<b class="num ${o.me > 0 ? 'bad' : 'good'}">${sg(-o.me * 100, 0)}点</b>${badge(o.level)}`), 'はっきりした損や得のある違いは、まだ見つかっていません。')}` : '<p>検討済みの局がもう少し増えると出ます。</p>';
}
/** The same findings in a few lines, for the summary. */
function spotsShort(recs) {
  const hs = recs.filter(h => h.an).slice(-SPOT_MAX); if (!hs.length) return '<p>牌譜を検討すると出ます。</p>';
  const mark = o => badge(o.sure ? 'sure' : 'hint'), L = habits(rules, hs).list.filter(o => o.sure || o.hint).sort((a, b) => b.sure - a.sure || a.p - b.p).slice(0, 3).map(o => `<b>${habitName(o)}</b>${mark(o)}`), W = situations(rules, hs).filter(o => (o.sure || o.hint) && o.diff < 0).sort((a, b) => a.p - b.p).slice(0, 2).map(o => `<b>${o.name}</b>が苦手${mark(o)}`);
  return (L.length + W.length ? list([...L, ...W]) : `<p>${hs.length < 12 ? `検討済みの局が12局から判定します(いま${hs.length}局)。` : 'はっきりした癖や苦手は、まだ見つかっていません。'}</p>`);
}
/** What the differences from kdens cost, kind by kind. */
function costView(recs) {
  const hs = recs.filter(h => h.an).slice(-SPOT_MAX); if (!hs.length) return SOFT;
  const C = cost(rules, hs, h => h); if (C.total.me == null || !C.all) return '<p class="soft">検討済みの局がもう少し増えると表示されます。</p>';
  return block('kdensと違う手での損得', costText(C), `${soft(`検討済み${C.n}局で、kdensと違う手を${C.all}回選びました。その種類ごとの損得を、100局あたりの点にしています。押すと実際の場面が出ます。`)}${ledger(C, lossCases)}${fold('場面別', forest(C.list.map(x => ({ name: x.name, est: -x.me * 100, lo: -x.hi * 100, hi: -x.lo * 100, level: x.level })), 0, '点') + soft('100局あたりの点で、左ほど損です。打牌と鳴きを足しても、序盤・中盤・終盤を足しても、合計になります。'))}${fold('数え方', soft('損得は、あなたの手とkdensの本命の手の、期待点の差です(このアプリの推定)。1つの手は1つの種類にだけ数えます。複数に当てはまるときは、手の遅れ、危なさ、受け入れ、役の順に先のものに入れます。1手ごとの推定は誤差が大きく(約8点)、「得」と出た1つの場面も多くは誤差です。種類ごとの合計を見てください。95%の範囲には、局ごとのばらつきと、推定そのものの偏りの不確かさを含めています。和了するかの判断とカンは含みません。'))}`);
}
/** What to work on, fan by fan, then the situations; everything leads to the hands it comes from. */
function spotsView(recs) {
  const hs = recs.filter(h => h.an).slice(-SPOT_MAX);
  if (!hs.length) return SOFT;
  const rows = h => spots(rules, h), H = habits(rules, hs), L = H.list, all = situations(rules, hs), p1 = x => (x * 100).toFixed(0), tag = o => badge(o.sure ? 'sure' : 'hint'), won = recs.filter(h => h.result.type !== 'draw' && h.result.winner === h.seat);
  const share = f => won.length < 20 ? '' : `<br>あなたの和了に付いた割合 ${pct(won.filter(h => h.result.fans.some(([id]) => (MEANS[f] ?? [f]).includes(id))).length / won.length)}(大会のkdens ${pct(MEANS[f] ? null : (REF.fans[f] || 0) / REF.wins)})`.replace('(大会のkdens –)', '');
  const found = L.filter(o => o.sure || o.hint).sort((a, b) => a.p - b.p).slice(0, 6), why = o => o.fan ? o.dir > 0 ? `kdensの切り方なら残った${aim(o.fan)}を、${o.more}回遠ざけています(逆は${o.less}回)。切る前に、あと何枚で${aim(o.fan)}になるかを数えましょう。${share(o.fan)}` : `kdensが見切った${aim(o.fan)}を、${o.less}回残しています(逆は${o.more}回)。ほかの役や速さと比べてみましょう。${share(o.fan)}` : `${o.text[1]}<br>${o.dir > 0 ? o.more : o.less}回(逆は${o.dir > 0 ? o.less : o.more}回)`;
  const used = new Set(), shown = (l, fan) => { l.forEach(c => used.add(c.h.id + ':' + c.r.k)); return cases(l, fan); };
  const lesson = o => `<div class="lesson"><h3>${habitName(o)}${tag(o)}</h3><p>${why(o)}</p>${shown(o.cases, o.fan)}</div>`;
  const bad = all.map((o, g) => ({ ...o, g })).filter(o => (o.sure || o.hint) && o.diff < 0).sort((a, b) => a.p - b.p).slice(0, 4), good = all.filter(o => (o.sure || o.hint) && o.diff > 0).sort((a, b) => a.p - b.p), tested = all.some(o => o.p != null);
  const known = new Map(L.filter(o => o.sure || o.hint).map(o => [o.i, o.dir]));
  const weak = o => { const t = typical(hs, rows, o.g, known); return `<div class="lesson"><h3>${o.name}${tag(o)}</h3><p>一致率${p1(o.same)}%。同じ難しさのほかの場面では${p1(o.expect)}%です(${o.hands}局${o.n}手)。${t.length ? `<br>ここで多いずれ: ${t.map(q => `<b>${habitName(HABITS[q.i].fan ? { fan: HABITS[q.i].fan } : q, q.dir)}</b>(${q.n}回、逆は${q.back}回)`).join('、')}` : ''}</p>${shown(casesIn(hs, rows, o.g, t, used))}</div>`; };
  const fans = L.filter(o => o.fan && o.more + o.less).sort((a, b) => b.more - a.more);
  const wide = Math.max(0.1, ...all.filter(o => o.p != null).map(o => Math.abs(o.diff)));
  const row = (o, g) => `<details class="sd" data-spot="${g}"><summary class="sr"><span>${o.name.replace(/の(打牌|鳴き判断)$/, '').replace(/での打牌$/, '')}<small>${o.n}手</small></span>${o.p == null ? '<span class="soft few">局数不足</span><em></em>' : `<span class="div"><i class="${o.diff < 0 ? 'neg' : ''}" style="width:${Math.abs(o.diff) / wide * 50}%"></i></span><em class="num">${o.diff > 0 ? '+' : o.diff < 0 ? '−' : ''}${Math.abs(o.diff * 100).toFixed(1)}</em>`}<span class="${o.sure ? o.diff > 0 ? 'plus' : 'minus' : 'soft'}">${o.sure ? 'はっきり' : o.hint ? 'ありそう' : o.p == null ? '' : '不明'}</span></summary><div></div></details>`;
  const list = k => [...new Set(all.filter(o => o.kind === k).map(o => o.split))].map(s => `<h4>${s}</h4>${all.map((o, g) => o.split === s ? row(o, g) : '').join('')}`).join('');
  spotsView.open = g => cases(casesIn(hs, rows, g)) || '<p class="soft small">kdensと違う手はありません。</p>';
  return `<section><h2>次に意識すること</h2>${found.length ? found.map(lesson).join('') : `<p class="soft">${H.n < 10 || hs.length < 12 ? `検討済みの局が12局以上になると判定を始めます(いま${hs.length}局)。` : 'はっきり癖と言えるものは、まだありません。下の表から、kdensと違う手を場面ごとに見られます。'}</p>`}
    ${fold('数え方', `<p class="small soft">kdensと違う打牌をしたとき、<b>あなたの全体的なずれの大きさを差し引いても</b>多いずれを癖としています。似た癖は、一番はっきりしたものにまとめます。鳴きは、kdensの本命との違いをそのまま数えます。ボタンを押すと、その場面の検討を開きます。</p>`)}</section>
    <section><h2>苦手な局面</h2>${bad.length ? bad.map(weak).join('') : `<p class="soft">${tested ? 'はっきり苦手と言える局面は、まだありません。' : `検討済みの局が15局以上になると判定を始めます(いま${hs.length}局)。`}</p>`}</section>
    <section><h2>得意な局面</h2>${good.length ? `<ul class="found">${good.map(o => `<li><b class="plus">${o.name}</b>${tag(o)}<br><span class="num">一致率 ${p1(o.same)}% / 同じ難しさのほかの場面 ${p1(o.expect)}%</span></li>`).join('')}</ul>` : `<p class="soft">${tested ? 'はっきり得意と言える局面は、まだありません。' : 'まだ判定できません。'}</p>`}</section>
    <section><h2>もっと見る</h2>${fold('遠ざけた役の回数', `${fans.length ? `<table><thead><tr><th>役</th><th>遠ざけた</th><th>逆</th><th>癖</th></tr></thead><tbody>${fans.map(o => `<tr><td>${aim(o.fan)}</td><td>${o.more}回</td><td>${o.less}回</td><td>${o.p == null ? '<span class="soft">少ない</span>' : o.sure || o.hint ? `<span class="${o.dir > 0 ? 'minus' : ''}">${o.dir > 0 ? '見落とし' : 'こだわり'}${tag(o)}</span>` : '<span class="soft">不明</span>'}</td></tr>`).join('')}</tbody></table>` : '<p class="soft">まだありません。</p>'}
    <p class="small soft">「遠ざけた」は、kdensの選択なら狙えた役が、あなたの選択で遠くなった回数。「逆」は、kdensが手放した役をあなたが残した回数です。狙えるとは、最短の手より1枚多いだけでその役を含む和了形になることです。1手で複数の役に数えることがあります。</p>`)}${fold('すべての局面', `<p class="small soft">行を押すと、その局面でkdensと大きく違った手が出ます。</p><h3>打牌</h3>${list(0)}<h3>鳴きの判断</h3>${list(1)}
    <p class="small soft">数字は、同じ難しさのほかの場面との一致率の差(ポイント)です。難しい場面ほど一致しにくいので、kdensの迷いの大きさで難しさをそろえ、<b>あなた自身のほかの場面</b>と比べています。kdensと違う手がすべて悪い手とは限りません。局面どうしは重なるので、1つの苦手が複数の行に出ることがあります。「危ない牌」は推定の放銃率が5%以上の牌です。最近の検討済み${hs.length}局が対象で、和了するかの判断とカンは含みません。</p>`)}</section>`;
}
// ---------- settings / data ----------
const SHARED = '送るのは、牌山と全員の手順、kdensの検討結果の要約、日時、対局の長さ、席、この端末に付けた無作為の番号です。名前や連絡先は送りません。見るのは作者だけです。';
const KEPT = '送るのをやめても、この端末の記録を消しても、送った分は作者の手元に残ります。';
/** For players who do not share: why there are records all the same. */
const local = () => !collect.on || collect.s.ok && !collect.ask ? '' : `<p class="small soft">${Object.keys(collect.s.sent).length ? '送るのは止めています。新しい記録は、この端末のブラウザの中だけに保存します。' : 'ここに出る記録は、この端末のブラウザの中だけに保存しています。作者には送っていません。'}</p>`;
/** The first screen: nothing of a hand leaves the device before the player agrees here. It never covers the table. */
function notice() {
  if (!collect.ask || view === 'table' || view === 'review' || !$('#sheet').hidden) return;
  sheet(`<h2>対局データを作者に送ってもよいですか</h2><p>「同意して始める」を押すと、これから打つ対局のデータを、統計の分析のために作者へ自動で送ります。名前や連絡先は含まず、公開もしません。</p><p>送るのは設定でいつでもやめられます。${collect.erases ? '送った分も消せます。' : '<b>送った分は消えません。</b>'}</p><p>「送らずに遊ぶ」でも、<b>対局・牌譜・検討・成績をすべて同じように使えます</b>。記録はこの端末の中だけに保存し、作者には送りません。${collect.strict ? '' : '(訪問者数だけは、だれかを区別せずに数えます)'}</p><p class="small"><a href="terms.html">利用規約とデータの扱い</a></p><div class="btns agree"><button class="${collect.strict ? '' : 'pri'}" data-do="shareyes">同意して始める</button><button data-do="shareno">送らずに遊ぶ</button></div>`);
}
function data() {
  const o = (k, n) => `<label class="opt"><span>${n}</span><input type="checkbox" role="switch" id="cfg-${k}" data-cfg="${k}" ${cfg[k] ? 'checked' : ''}></label>`;
  const cloud = { none: collect.on && collect.s.ok ? 'この端末のブラウザに保存しています。' : 'この端末のブラウザにだけ保存しています。', connecting: 'クラウドに接続しています…', ok: store.dirty.size ? `クラウドへ送信中(残り${store.dirty.size}件)` : 'この端末とクラウドの両方に保存済みです。', error: `クラウドに保存できていません(${esc(store.cloudError)})。端末には残っています。` }[store.cloud];
  app.innerHTML = `<div class="page"><h1>設定</h1>
    <section><h2>対局</h2>${nameRow()}<p class="small soft">12文字まで。対局と検討の画面に出ます。この端末にだけ保存し、作者には送りません。</p>${o('land', '卓を横画面で表示(端末が縦でも)')}${o('assist', '聴牌の待ち・番数を表示(8番以上だけ)')}${o('onetap', '1回のタップで打牌')}${o('numbers', '牌の隅に数字を表示')}
      <label class="opt"><span>進行の速さ</span><select id="cfg-speed">${[[80, '速い'], [200, 'ふつう'], [700, 'ゆっくり']].map(([v, n]) => `<option value="${v}" ${cfg.speed == v ? 'selected' : ''}>${n}</option>`).join('')}</select></label></section>
    <section><h2>記録</h2><p>${store.list().length}局。${cloud}</p>${store.localError ? `<p class="small">端末に保存できません: ${esc(store.localError)}</p>` : ''}
      <div class="btns"><button data-do="export">すべて書き出す</button><button data-do="import">読み込む</button>${store.cloud === 'error' ? '<button data-do="sync">クラウドに再接続</button>' : ''}</div><input type="file" id="file" accept=".json,application/json" hidden></section>
    ${collect.on ? `<section><h2>作者への対局データの送信</h2><p>${collect.s.ok ? `対局データを送っています(送信済み${Object.keys(collect.s.sent).length}局)。` : `${Object.keys(collect.s.sent).length ? `送るのは止めています(前に送った${Object.keys(collect.s.sent).length}局は作者の手元に残っています)。新しい記録は、この端末の中だけに保存します。` : '対局データは送っていません。牌譜や成績は、この端末の中だけに保存した記録から出しています。作者には見えません。'}`}</p><p class="small soft">${SHARED}${collect.erases ? '' : KEPT}<a href="terms.html">利用規約とデータの扱い</a></p><div class="btns">${collect.s.ok || collect.erases && collect.s.id ? `<button data-do="shareoff">${collect.erases ? 'やめて、送った分も消す' : '送るのをやめる'}</button>` : '<button data-do="shareyes">これからの対局を送る</button>'}${collect.older ? `<button data-do="shareall">以前の${collect.older}局も送る</button>` : ''}</div></section>` : ''}
    <section><h2>リセット</h2><div class="btns"><button data-do="reset">牌譜と成績をすべて消す</button><button data-do="resetcfg">設定を初期状態に戻す</button></div></section>
    <section><h2>AI</h2><div class="aistat">${aiStatus()}</div>
      <p class="small soft">kdens3は、IJCAI 2026麻雀AI大会に出場した3モデルの平均で打つAIです(<a href="https://huggingface.co/Dannibal/ijcai-mahjong-ckpts-2026">公開モデル</a>、MIT)。軽量化せず、そのままこの端末で動かしています。算番は<a href="https://github.com/ailab-pku/PyMahjongGB">PyMahjongGB</a>と同じ計算部品です。</p>
      <p class="small soft">検討の「kdens」は、kdensがその手を選ぶ割合です。「和了率」はその牌を切った後にその局を和了する確率、「放銃率」はその牌でロンされる確率です。和了率は、その先を全員がkdensのような強さで打つとした推定です。チーとポンは、鳴いた後にkdensが選ぶ牌を切った時点の値です。カンは、次に引く可能性のある牌すべてについて同じ計算をした平均です。カンの放銃率は槍槓される確率で、対象になるのは加カンだけです。和了率は、平均では実際とよく合いますが、1局面ごとには11ポイントほどの誤差があるので、参考程度にしてください。どちらを切るかは、和了率の数ポイントの差ではなく「kdens」の割合で比べてください。</p><p class="small soft">「待ち」は、8番以上で和了できる牌のうち、あなたから見えていない枚数です。「山」は、そのうち他家の手ではなく山に残っている枚数の予想です。捨て牌や鳴きから推定します。実戦の聴牌約49万回では、平均で予想2.2枚に対して実際も2.2枚でした。1回ごとには1枚ほどずれます。</p><p class="small soft">「鳴かれ」は、その牌を切ったときに誰かがチー・ポン・カンする確率です。候補の行や手牌を押すと、人ごとの内訳が盤面の中央(狭い画面では候補の下)に出ます。チーは下家だけができ、カンは1%以上のときだけ出します。捨て牌・副露・残り枚数など、あなたから見える情報だけを使った推定で、相手がkdensのように打つとした値です。平均では実際とよく合います。</p><p class="small soft">アプリの版: ${VERSION}</p><div class="btns"><button data-do="update">最新版に更新</button></div></section></div>`;
}
async function saveFile(name, obj) {
  const text = JSON.stringify(obj);
  try {
    if (self.claude?.use) {
      const d = await claude.use('downloads');
      if (d) { await d.save({ filename: name, data: text }); return toast('書き出しました'); }
      await navigator.clipboard.writeText(text); return toast('JSONをコピーしました');
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch (e) { toast('書き出せませんでした'); }
}
/** Imported hands are replayed and rebuilt from walls + moves, so a damaged or edited file cannot get in. */
async function importFile(f) {
  let ok = 0, bad = 0;
  try {
    const j = JSON.parse(await f.text());
    for (const r of Array.isArray(j.hands) ? j.hands : []) {
      try {
        if (!/^[\w-]{3,60}$/.test(r.id) || !/^[\w-]{3,40}$/.test(r.match) || ![0, 1, 2, 3].includes(r.seat) || ![0, 1, 2, 3].includes(r.quan) || !LENS.includes(r.len) || !/^[A-Za-h]{136}$/.test(r.walls) || !Number.isInteger(r.no) || !Number.isFinite(r.at)) throw 0;
        const w = unpackWalls(r.walls);
        if (w.flat().sort((a, b) => a - b).some((t, i) => t !== i >> 2)) throw 0;
        const h = new Hand(rules, { quan: r.quan, walls: w });
        for (let i = 0; h.phase !== 'end';) { const c = {}; for (const p of h.deciders()) c[p] = r.moves[i++]; h.step(c); }
        if (store.recs.has(r.id) && !store.recs.get(r.id).del) continue;
        await store.save({ id: r.id, match: r.match, no: r.no, len: r.len, at: r.at, quan: r.quan, seat: r.seat, walls: r.walls, moves: h.moves, result: clean(h.result), ...(store.recs.has(r.id) ? { v: (store.recs.get(r.id).v || 0) + 1 } : {}) });
        ok++;
      } catch { bad++; }
    }
    toast(`${ok}局を読み込みました${bad ? `(${bad}局は不正なため除外)` : ''}`);
  } catch { toast('このファイルは読み込めません'); }
}

// ---------- events ----------
const DO = {
  start() { if (G && G.hand && !G.hand.saved && !DO.start.sure) { DO.start.sure = true; setTimeout(() => { DO.start.sure = false; }, 4000); return toast('途中の局は記録されません。もう一度押すと新しく始めます'); } DO.start.sure = false; ai.load(); newGame(); },
  resume() { ai.load(); openHand(); },
  retry() { closeSheet(); ai.load().then(() => openHand(), () => openHand()); },
  loadai() { ai.load(); },
  leave() { T = null; go('home'); },
  next() { closeSheet(); G.no++; newHand(); },
  end() { G = null; T = null; ls.set('game', null); go('home'); },
  reviewnow() { const r = store.recs.get(G.hand.saved); if (r) openReview(r); },
  nocall() { T.nocall = !T.nocall; drawTable(); },
  tostats() { go('stats'); },
  menu() { sheet(`<h2>メニュー</h2><div class="btns"><button data-do="help">番数表</button><button data-do="turn">${document.body.classList.contains('land') ? '縦画面にする' : '横画面にする'}</button>${document.fullscreenEnabled ? `<button data-do="full">${document.fullscreenElement ? '全画面をやめる' : '全画面にする'}</button>` : ''}<button data-do="leave">中断して戻る</button><button class="pri" data-do="close">対局に戻る</button></div><p class="small soft">中断しても、続きから打てます。</p>`); },
  turn() { const land = document.body.classList.contains('land'); if (land && innerWidth > innerHeight) return toast('端末を縦に持つと縦画面になります'); if (!land && innerWidth >= innerHeight) return; cfg.land = !land; ls.set('cfg', cfg); closeSheet(); refresh(); },
  full() { closeSheet(); (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => toast('このブラウザでは全画面にできません')); },
  reset() {
    const n = store.list().length;
    sheet(`<h2>牌譜と成績をすべて消しますか</h2><p>${n}局の牌譜、成績、検討結果${G ? 'と、途中の対局' : ''}を消します。${store.cloud === 'none' ? '' : 'クラウドに保存した分も消えます。'}元に戻せません。${collect.s.ok ? '作者に送った分は残ります。' + (collect.erases ? '消すときは、先に「やめて、送った分も消す」を押してください。' : '') : ''}</p>
      ${n ? '<p class="small soft">残しておきたい場合は、先に「すべて書き出す」で保存してください。あとで読み込めます。</p>' : ''}<div class="btns"><button class="pri" data-do="resetyes">すべて消す</button>${n ? '<button data-do="export">すべて書き出す</button>' : ''}<button data-do="close">やめる</button></div>`);
  },
  async resetyes() {
    $('#sheet [data-do=resetyes]').disabled = true;
    await store.clear(); G = null; T = null; R = null; ls.set('game', null);
    go('data'); toast(store.localError ? '端末の記録を消せませんでした' : store.cloud === 'error' ? '端末の記録を消しました。クラウドの分は、次に接続できたときに消えます' : 'すべて消しました');
  },
  update() { update(true); },
  resetcfg() { sheet('<h2>設定を初期状態に戻しますか</h2><p>牌譜と成績は消えません。</p><div class="btns"><button class="pri" data-do="resetcfgyes">設定を戻す</button><button data-do="close">やめる</button></div>'); },
  resetcfgyes() { for (const k in cfg) delete cfg[k]; Object.assign(cfg, DEFAULTS); named(); ls.set('cfg', null); makeSheet(cfg.numbers); go('data'); toast('設定を戻しました'); },
  shareyes() { closeSheet(); collect.answer(true); collect.visit(); toast('ありがとうございます'); if (view === 'data') data(); },
  shareall() { collect.answer(true, true).then(() => { if (view === 'data') data(); }); toast('ありがとうございます'); if (view === 'data') data(); },
  async shareno() { if (Object.keys(collect.s.sent).length) return DO.shareoff(); closeSheet(); collect.answer(false); toast('対局データは送りません。記録はこの端末の中だけです'); if (view === 'data') data(); },
  async shareoff() { const all = collect.erases; try { await collect.stop(); toast(all ? '送信をやめ、送った分を消しました' : '送信をやめました'); } catch { toast('送信はやめました。送った分はまだ消せていません。通信できるときにもう一度押してください'); } closeSheet(); if (view === 'data') data(); },
  help: fanTable, close: closeSheet,
  back() { if (WATCH) { closeSheet(); return tell({ close: true }); } const b = R.back; R = null; if (b === 'table' && T) { go('table'); resultSheet(); } else go(b === 'stats' ? b : 'records'); },
  reopen() { R.open = !R.open; drawReview(); },
  fansheet() { const h = stateAt(R.k), me = R.rec.seat; sheet(resultBody(h.result, h, me) + pts([0, 1, 2, 3].map(j => h.result.scores[(me + j) % 4])) + '<button data-do="close">閉じる</button>'); },
  recmenu() { sheet('<h2>この牌譜</h2><div class="btns"><button data-do="exportone">書き出す</button>' + (WATCH ? '' : '<button data-do="del">削除する</button>') + '<button data-do="close">閉じる</button></div>'); },
  exportone() { saveFile(`kdens-${R.rec.id}.json`, { app: 'kdens-mcr', v: 1, hands: [R.rec] }); closeSheet(); },
  del() { sheet('<h2>この牌譜を削除しますか</h2><p>成績からも除かれ、元に戻せません。</p><div class="btns"><button data-do="delyes">削除する</button><button data-do="close">やめる</button></div>'); },
  async delyes() { const r = R.rec; R = null; await store.remove(r); go('records'); toast('削除しました'); },
  fanall() { fanAll = true; const y = app.scrollTop; stats(); app.scrollTop = y; },
  more() { shown += 20; records(); },
  async allreview() { const l = store.list().filter(fresh).sort((a, b) => b.at - a.at); toast(`${l.length}局を検討します`); for (const r of l) { if (store.recs.get(r.id)?.del) continue; const p = review(r); if (view === 'records') records(); try { await p; } catch { toast('検討を中断しました'); break; } } if (view === 'records') records(); },
  export() { saveFile(`kdens-${new Date().toLocaleDateString('sv-SE')}.json`, { app: 'kdens-mcr', v: 1, hands: store.list() }); },
  import() { $('#file').click(); },
  sync() { store.sync(); },
};
document.addEventListener('pointerdown', () => desk.touch(), { passive: true });
document.addEventListener('click', e => {
  const b = e.target.closest('button,[data-pick]'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.do) DO[d.do]();
  else if (d.tab) go(d.tab);
  else if (d.act != null) act(+d.act);
  else if (d.pick != null || (d.tile != null && view === 'review')) { R.pick = { k: R.k, t: +(d.pick ?? d.tile) }; drawReviewState(); }
  else if (d.tile != null) tapTile(+d.tile, +d.i);
  else if (d.len) { cfg.len = +d.len; ls.set('cfg', cfg); home(); }
  else if (d.kind) { kind = d.kind; shown = Math.min(shown, 20); records(); }
  else if (d.rec) openReview(store.recs.get(d.rec), d.at);
  else if (d.fan) { fanMin = +d.fan; const y = app.scrollTop; stats(); app.scrollTop = y; }
  else if (d.fanmode) { fanMode = d.fanmode; const y = app.scrollTop; stats(); app.scrollTop = y; }
  else if (d.part) { part = d.part; stats(); const p = $('.parts'); if (p.getBoundingClientRect().top < 0) p.scrollIntoView(); }
  else if (d.range) { range = d.range === 'all' ? 'all' : +d.range; stats(); }
  else if (d.step) { R.k = Math.max(0, Math.min(R.steps.length, R.k + +d.step)); drawReviewState(); }
  else if (d.own) toOwn(+d.own);
  else if (d.jump) jump(+d.jump);
  else if (d.line) { R.line = d.line; R.k = 0; build(); drawReview(); }
});
document.addEventListener('toggle', e => { const d = e.target; if (d.dataset?.spot && d.open && !d.lastChild.innerHTML) d.lastChild.innerHTML = spotsView.open(+d.dataset.spot); }, true);
document.addEventListener('input', e => {
  if (e.target.id === 'name') { cfg.name = nameOf(e.target.value); named(); ls.set('cfg', cfg); return; }
  if (e.target.id !== 'seek') return;
  R.k = +e.target.value;
  drawReview.raf ??= requestAnimationFrame(() => { drawReview.raf = null; if (view === 'review') drawReviewState(); });
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'name') { t.value = cfg.name = nameOf(t.value); named(); }
  else if (t.dataset.cfg) cfg[t.dataset.cfg] = t.checked;
  else if (t.id === 'cfg-speed') cfg.speed = +t.value;
  else if (t.id === 'file') { if (t.files[0]) importFile(t.files[0]); t.value = ''; return; } else return;
  ls.set('cfg', cfg); if (t.dataset.cfg === 'numbers') makeSheet(cfg.numbers);
});
document.addEventListener('keydown', e => {
  if (e.target.id === 'name' && e.key === 'Enter' && !e.isComposing) e.target.blur();
  if (e.key === 'Escape') { if ($('#sheet [data-do=close]')) closeSheet(); else if (WATCH && R) DO.back(); }
  if (view === 'review' && e.target.id !== 'seek' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { R.k = Math.max(0, Math.min(R.steps.length, R.k + (e.key === 'ArrowRight' ? 1 : -1))); drawReviewState(); }
});

try {
  const art = makeSheet(cfg.numbers);
  rules = await Rules.load(await (await fetch(new URL('../mcr.wasm', import.meta.url))).arrayBuffer());
  if (WATCH) {
    await art; ai.load().catch(() => {});
    addEventListener('message', e => {
      const d = e.source === parent && e.origin === location.origin && e.data, m = d?.show; if (d?.work) review(d.work, d.quiet).catch(x => tell({ id: d.work.id, fail: x.message })); if (!m) return;
      WHO[0] = m.name; openReview(m.rec, m.at).catch(x => toast(x.message));
    });
    app.innerHTML = ''; tell({ ready: true });
  } else {
  await Promise.all([store.open(), art]);
  ai.load();
  let v = 'home'; try { v = sessionStorage.getItem('view') || 'home'; } catch { /* ok */ }
  if (G && v === 'table') openHand(); else go(TABS.includes(v) ? v : 'home');
  const greet = () => { collect.visit(); notice(); collect.flush(); };
  greet(); catchUp();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { update(); greet(); catchUp(); } });
  }
} catch (e) {
  app.innerHTML = `<p class="boot">起動できませんでした。<br>${esc(e.message)}<br><br>iOS 16.4以降のSafari、または新しいChromeで開いてください。</p>`;
}
