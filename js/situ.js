// Strong and weak situations: where a player's choices fall behind kdens more, or less, than in the rest of their play.
import { A, decode, replay } from './engine.js?v=869e23b0';
import { valueOf, tiltOf, TILT, riskOf, unseen } from './analysis.js?v=869e23b0';
import { distances, AIMS } from './yaku.js?v=869e23b0';
import { tP, normalP, gap, judge, steady } from './stats.js?v=869e23b0';

/** Ways to divide discards (0) and decisions on other players' tiles (1). Every decision is in one group of each division, or in none. */
export const SPLITS = [
  [0, '巡目', ['序盤(1〜5巡目)の打牌', '中盤(6〜10巡目)の打牌', '終盤(11巡目から)の打牌']],
  [0, '手の進み', ['聴牌が取れる手の打牌', '1向聴の打牌', '2向聴の打牌', '3向聴以上の打牌']],
  [0, '自分の副露', ['門前での打牌', '1つ鳴いた後の打牌', '2つ以上鳴いた後の打牌']],
  [0, '相手の副露', ['だれも2つ鳴いていない場面の打牌', '2つ鳴いた相手がいる場面の打牌', '3つ以上鳴いた相手がいる場面の打牌']],
  [0, '危険度', ['危ない牌を持っていない場面の打牌', '危ない牌を持っている場面の打牌']],
  [0, '手の形', ['一色に寄った手の打牌', '対子・刻子が多い手の打牌', 'ふつうの形の手の打牌']],
  [1, '鳴きの種類', ['チーするかの判断', 'ポンするかの判断']],
  [1, '鳴く時期', ['序盤(5巡目まで)の鳴き判断', '中盤(6〜10巡目)の鳴き判断', '終盤(11巡目から)の鳴き判断']],
  [1, '鳴く前の手', ['1向聴以内からの鳴き判断', '2向聴からの鳴き判断', '3向聴以上からの鳴き判断']],
  [1, '鳴く前の副露', ['門前からの鳴き判断', '1つ以上鳴いた後の鳴き判断']],
];
export const SPOTS = SPLITS.flatMap(([kind, split, names], s) => names.map((name, g) => ({ kind, split, name, s, g })));
const first = SPLITS.map((_, s) => SPOTS.findIndex(x => x.s === s));
/** A tile counts as dangerous when its chance of being won on is at least this. */
export const DANGER = 0.05;

const value = (x, a) => valueOf(x, a)[1];
/** Points per unit of TILT.k, for an average choice. */
const PER = 6.2;
/** Expected points lost against kdens' favourite at one decision, below 0 when yours is estimated higher; null when unknown. */
export const lossOf = x => { const b = x.t[0][0], p = value(x, x.a), q = value(x, b); return x.a === b ? 0 : p == null || q == null ? null : Math.round((q - p) * 10) / 10; };
/** A review in short, per decision: [step, your choice, expected points lost or null, highest risk in hand or null,
 *  then for kdens' favourites (best first) and your choice: action, chance with kdens, risk of that discard or null]. */
export function lean(an) {
  if (an.l) return an.l;                                                       // already short (hands sent to the owner's store)
  return an.d.map(x => {
    const best = x.t[0][0], list = x.t.some(y => y[0] === x.a) ? x.t : [...x.t, [x.a, x.p]];
    let risk = null; for (let i = 1; i < (x.r?.length ?? 0); i += 2) risk = Math.max(risk ?? 0, x.r[i]);
    return [x.k, x.a, lossOf(x), risk, ...list.flatMap(([c, p]) => [c, p, c >= A.PLAY && c < A.CHI ? riskOf(x, c - A.PLAY) : null])];
  });
}

/** A short review that came over the net, checked number by number; undefined when anything else is in it. Anybody can send to the store. */
export function sound(an) {
  const act = a => Number.isInteger(a) && a >= 0 && a < 235, part = p => typeof p === 'number' && p >= 0 && p <= 1, pts = v => v === null || typeof v === 'number' && Math.abs(v) < 2000;
  const row = r => Array.isArray(r) && r.length >= 7 && r.length % 3 === 1 && r.length < 40 && Number.isInteger(r[0]) && r[0] >= 0 && act(r[1]) && pts(r[2]) && (r[3] === null || part(r[3])) && r.slice(4).every((v, i) => i % 3 ? i % 3 === 2 && v === null || part(v) : act(v)) && r.slice(4).some((v, i) => i % 3 === 0 && v === r[1]);
  if (!an || !Number.isInteger(an.v) || !(pts(an.s ?? null)) || !Array.isArray(an.l) || an.l.length > 200 || !an.l.every(row)) return undefined;
  return { v: an.v, l: an.l, ...(an.s == null ? {} : { s: an.s }), ...(an.c ? { c: 1 } : {}) };
}
/** The other way: a short review as far as the review screen can show it while the full one is being made. */
export function brief(an) {
  if (!(an = sound(an))) return undefined;
  return { v: 0, d: an.l.map(r => { const t = [], x = { k: r[0], a: r[1] }; x.r = []; for (let i = 4; i < r.length; i += 3) { t.push([r[i], r[i + 1]]); if (r[i + 2] != null) x.r.push(r[i] - A.PLAY, r[i + 2]); } x.t = t; x.p = t.find(y => y[0] === x.a)[1]; if (!x.r.length) delete x.r; return x; }) };
}

/** A short review as analyze() takes it to work the estimates out again: kdens' opinions and the score of its own game stay; only those are needed. */
export function seed(an, seat) {
  if (!((an = sound(an))?.v >= 5)) return undefined;
  const d = an.l.map(r => { const t = []; for (let i = 4; i < r.length; i += 3) t.push([r[i], r[i + 1]]); const p = t.find(y => y[0] === r[1])[1]; return { k: r[0], a: r[1], p, t: t.slice(0, 5) }; });   // a sixth is there only because it was chosen
  return { v: 5, d, ...(an.s == null ? {} : { shadow: { result: { scores: [0, 1, 2, 3].map(i => i === seat ? an.s : 0) } } }) };
}

/** What a choice can be off in. Each is counted both ways; the text says what to do about it. */
export const HABITS = [
  { id: 'slow', more: ['手を遅らせる切り方が多い', 'kdensは向聴数を保つ牌を切っています。切る前に、その牌で向聴数が戻らないかを確かめましょう。'], less: ['向聴数にこだわりすぎ', 'kdensは役や安全のために、いったん向聴数を戻しています。進んでも8番に届かない手なら、作り直しも考えましょう。'] },
  { id: 'narrow', more: ['受け入れの狭い方を選びがち', '向聴数は同じでも、kdensは有効牌の多い方を残しています。残り枚数を数えてから切りましょう。'], less: ['有効牌の枚数を優先しすぎ', 'kdensは有効牌が減っても、8番に届く役や安全を優先しています。その枚数で和了できる形になるかを確かめましょう。'] },
  { id: 'risk', more: ['危ない牌を切りすぎ', 'kdensは放銃率が3ポイント以上低い牌を選んでいます。同じくらいの手なら、安全な方を切りましょう。'], less: ['安全を優先しすぎ', 'kdensは多少の危険があっても、手を進める牌を切っています。'] },
  { id: 'honor', more: ['字牌を切るのが早い', 'kdensは字牌をもう少し残しています。五門斉・混一色・全不靠・刻子の役に使えないかを見ましょう。'], less: ['字牌を残しすぎ', 'kdensは字牌を先に切っています。使う役が決まっていない字牌は、早めに切りましょう。'] },
  { id: 'pair', more: ['対子・刻子を崩しすぎ', 'kdensは対子を残しています。雀頭やポンの材料として足りているかを確かめましょう。'], less: ['対子を残しすぎ', 'kdensは対子を崩しています。雀頭は1つで足りることが多いです。'] },
  { id: 'chi', claim: true, more: ['チーしすぎ', 'kdensなら見送る場面で鳴いています。鳴いた後に8番に届く役があるかを、先に確かめましょう。'], less: ['チーの見送りすぎ', 'kdensなら鳴く場面で見送っています。役が見えている手なら、チーで早めましょう。'] },
  { id: 'peng', claim: true, more: ['ポンしすぎ', 'kdensなら見送る場面で鳴いています。順子の役や雀頭をなくしていないかを確かめましょう。'], less: ['ポンの見送りすぎ', 'kdensなら鳴く場面で見送っています。'] },
  ...AIMS.map(fan => ({ id: 'f' + fan, fan })),
];
const WHERE = Object.fromEntries(HABITS.map((h, i) => [h.id, i]));
/** The hand as it stands after action a: tiles, melds, missing tiles in all and per followed fan. */
function after(rules, h, me, a, left) {
  const hand = h.hands[me].slice(), d = decode(a), out = t => hand.splice(hand.indexOf(t), 1);
  let packs = h.packs[me], pair = false;
  if (d.k === 'play') { pair = hand.filter(t => t === d.tile).length > 1; out(d.tile); }
  else if (d.k === 'chi') { for (const t of [d.tile - 1, d.tile, d.tile + 1]) if (t !== h.cur) out(t); packs = [...packs, { t: 1, tile: d.tile }]; }
  else if (d.k === 'peng') { out(d.tile); out(d.tile); packs = [...packs, { t: 2, tile: d.tile }]; }
  else if (d.k !== 'pass') return null;
  let n = 9, wide = 0;
  for (const t of hand.length % 3 === 1 ? [null] : new Set(hand)) { const rest = hand.slice(); if (t != null) rest.splice(rest.indexOf(t), 1); const s = rules.shanten(rest); if (s.n < n) { n = s.n; wide = 0; } if (s.n === n) wide = Math.max(wide, s.useful.reduce((x, u) => x + left[u], 0)); }
  return { k: d.k, tile: d.tile, n, wide, pair, far: distances(hand, packs, left) };
}
/** In what `x` differs from kdens' choice `b`: {habit: 1 more, -1 less}. A fan counts while at most one tile further than the fastest hand. */
function differs(x, b) {
  const m = {}, put = (id, v) => { if (v) m[WHERE[id]] = v; };
  if (x.k === 'play') {
    put('slow', Math.sign(x.n - b.n)); if (x.n === b.n) put('narrow', x.wide < b.wide * 0.75 ? 1 : b.wide < x.wide * 0.75 ? -1 : 0);
    if (x.risk != null && b.risk != null) put('risk', x.risk - b.risk >= 0.03 ? 1 : b.risk - x.risk >= 0.03 ? -1 : 0);
    put('honor', (x.tile >= 27) - (b.tile >= 27)); put('pair', x.pair - b.pair);
  } else for (const k of ['chi', 'peng']) put(k, (x.k === k) - (b.k === k));
  for (const f of AIMS) { const d = x.far[f] - b.far[f]; if (d > 0 && b.far[f] <= b.n + 2) put('f' + f, 1); else if (d < 0 && x.far[f] <= x.n + 2) put('f' + f, -1); }
  return m;
}
/** For a choice that is not kdens': how it differs (m), and the same for kdens' other favourites: alts [[log chance, differences], ...], `at` = yours among them or -1. */
function marks(rules, h, me, x) {
  const left = Array.from({ length: 34 }, (_, t) => unseen(h, me, t)), see = i => { const s = after(rules, h, me, x[i], left); if (s) s.risk = x[i + 2]; return s; }, b = see(4), alts = [];
  let mine = null, at = -1;
  if (!b) return null;
  for (let i = 7; i < x.length; i += 3) {
    const s = see(i), me = x[i] === x[1]; if (!s || (s.k === 'play') !== (b.k === 'play')) continue;
    const m = differs(s, b);
    if (me) mine = { m, far: AIMS.map(f => [b.far[f], s.far[f]]) };
    if (i >= 19) continue;                                                     // below kdens' five: it is only here because you chose it
    if (me) at = alts.length;
    alts.push([Math.log(x[i + 1] + 0.003), m]);
  }
  return mine && { ...mine, alts, at };
}
/** Rows per hand, kept because they are slow to find; the owner's page also keeps them between visits. */
export const cache = new Map(), ready = rec => cache.has((rec.player ?? '') + rec.id + ':' + rec.an?.v);
/** The decisions of one reviewed hand: {k, kind, same, top, act, best, p, loss, diff, groups}; loss in expected points, null when it was not estimated. */
export function spots(rules, rec) {
  const id = (rec.player ?? '') + rec.id + ':' + rec.an.v, old = cache.get(id);
  if (old) return old;
  const at = new Map(lean(rec.an).map(x => [x[0], x])), me = rec.seat, out = [];
  let k = 0;
  replay(rules, rec, h => {
    const x = at.get(k++);
    if (!x) return;
    let [k0, act, loss, risk, best, sure] = x; const own = h.phase === 'self', legal = h.options[me];
    if (best === A.HU || act === A.HU || h.phase === 'rob' || (own && h.turn !== me)) return;       // taking a win is another question
    const tilt = act === best ? 0 : PER * tiltOf(x[x.indexOf(act, 4) + 1], sure);
    if (loss != null && rec.an.l && !rec.an.c) loss += tilt * TILT.k;                                // sent before the correction
    const turn = h.rivers[me].length, melds = h.packs[me].filter(p => !p.hidden).length, third = n => n < 5 ? 0 : n < 10 ? 1 : 2, set = [];
    if (own) {
      if (best < A.PLAY || best >= A.CHI || act < A.PLAY || act >= A.CHI) return;                    // kongs are too rare to judge
      const hand = h.hands[me], all = new Array(34).fill(0);
      let n = 9;
      if (h.drawn != null) { const s = rules.shanten(hand.slice(0, -1)); n = Math.max(0, s.n - s.useful.includes(h.drawn)); }   // the drawn tile helps or not: no need to try every discard
      else for (const t of new Set(hand)) { const rest = hand.slice(); rest.splice(rest.indexOf(t), 1); n = Math.min(n, rules.shanten(rest).n); }
      for (const t of hand) all[t]++;
      const pairs = all.filter(c => c > 1).length + h.packs[me].filter(p => p.t > 1).length;
      for (const p of h.packs[me]) if (p.t === 1) for (const t of [p.tile - 1, p.tile, p.tile + 1]) all[t]++; else all[p.tile] += 3;
      const suit = [0, 1, 2].map(s => all.slice(s * 9, s * 9 + 9).reduce((a, b) => a + b, 0)), honors = all.slice(27).reduce((a, b) => a + b, 0), big = Math.max(...suit);
      const open = Math.max(...[1, 2, 3].map(i => h.packs[(me + i) % 4].length));
      set.push([0, third(turn)], [1, Math.min(3, n)], [2, Math.min(2, melds)], [3, Math.max(0, Math.min(2, open - 1))], [5, big >= 8 && big + honors >= 11 ? 0 : pairs >= 4 ? 1 : 2]);
      if (risk != null) set.push([4, +(risk >= DANGER)]);
    } else {
      const kinds = legal.map(a => decode(a).k), n = rules.shanten(h.hands[me]).n, chi = kinds.includes('chi'), peng = kinds.includes('peng');
      if (!chi && !peng) return;
      if (chi !== peng) set.push([6, +peng]);
      set.push([7, third(turn)], [8, n <= 1 ? 0 : n === 2 ? 1 : 2], [9, +(melds > 0)]);
    }
    out.push({ k: k0, turn, kind: own ? 0 : 1, same: act === best, top: sure, act, best, p: x[x.indexOf(act, 4) + 1], loss, tilt, diff: act === best ? null : marks(rules, h, me, x), groups: set.map(([s, g]) => first[s] + g) });
  });
  cache.set(id, out);
  return out;
}

/** Solves A x = b for a small symmetric matrix. */
function solve(M, b) {
  const n = b.length, a = M.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
    [a[i], a[p]] = [a[p], a[i]];
    if (Math.abs(a[i][i]) < 1e-12) a[i][i] = 1e-12;
    for (let r = 0; r < n; r++) if (r !== i) { const f = a[r][i] / a[i][i]; for (let c = i; c <= n; c++) a[r][c] -= f * a[i][c]; }
  }
  return a.map((r, i) => r[n] / r[i]);
}
/** How hard a decision is, by how sure kdens is of its own choice. */
const hard = p => { const q = Math.min(0.995, Math.max(0.05, p)), l = Math.log(q / (1 - q)); return [1, l, l * l / 4]; };
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), sig = z => 1 / (1 + Math.exp(-z));

/**
 * hs: reviewed hands. The player's own chance of agreeing with kdens is fitted on how hard each decision is; a situation stands
 * out when the agreement in it is off that line. Decisions of one hand (or of one `cluster`) go together, so the error is taken over hands.
 * Every situation: n, hands, same and expect (agreement and what the player's other play predicts at equal difficulty),
 * diff, p, sure (after Holm's correction for all situations), hint, loss (points per hand lost there).
 */
export function situations(rules, hs, cluster = h => h, rowsOf = h => spots(rules, h)) {
  const rows = []; hs.forEach(h => { const c = cluster(h); for (const r of rowsOf(h)) rows.push({ ...r, c }); });
  const out = SPOTS.map(s => ({ ...s, n: 0, hands: 0, same: null, expect: null, diff: null, p: null, sure: false, hint: false, loss: 0, each: null }));
  for (const kind of [0, 1]) {
    const R = rows.filter(r => r.kind === kind), Z = R.map(r => hard(r.top)), K = 3;
    let w = [0, 1, 0];
    const normal = (f, ridge = 1e-3) => { const M = Array.from({ length: K }, (_, i) => Array.from({ length: K }, (_, j) => i === j ? ridge : 0)), b = new Array(K).fill(0); Z.forEach((z, i) => { const [v, y] = f(i); for (let p = 0; p < K; p++) { b[p] += z[p] * y; for (let q = 0; q < K; q++) M[p][q] += z[p] * z[q] * v; } }); return [M, b]; };
    for (let it = 0; it < 12; it++) { const [M, b] = normal(i => { const p = sig(dot(Z[i], w)); return [p * (1 - p), R[i].same - p]; }); const d = solve(M, b); w = w.map((v, i) => v + Math.max(-2, Math.min(2, d[i]))); }
    const P = Z.map(z => sig(dot(z, w)));
    out.forEach((o, g) => {
      if (o.kind !== kind) return;
      const inside = R.map(r => r.groups.includes(g)), by = new Map(), all = new Set();
      let n = 0, same = 0, ex = 0, loss = 0, lost = 0;
      R.forEach((r, i) => { if (!inside[i]) return; n++; same += r.same; ex += P[i]; all.add(r.c); if (r.loss != null) { loss += r.loss; lost++; } });
      Object.assign(o, { n, hands: all.size, same: n ? same / n : null, loss: hs.length ? loss / hs.length : 0, each: lost ? loss / lost : null });
      if (!n || n === R.length) return;
      // Score test: the part of "inside" that difficulty does not explain, against the part of the agreement it does not explain.
      const [M, b] = normal(i => { const v = P[i] * (1 - P[i]); return [v, v * inside[i]]; }), c = solve(M, b);
      let U = 0, I = 0;
      R.forEach((r, i) => { const x = inside[i] - dot(Z[i], c), u = x * (r.same - P[i]); U += u; I += x * inside[i] * P[i] * (1 - P[i]); by.set(r.c, (by.get(r.c) || 0) + u); });
      let V = 0; for (const u of by.values()) V += u * u;
      const z = V ? U / Math.sqrt(V) : 0;
      // The step to the group's own level, turned into percentage points at the difficulty of its decisions.
      const step = I > 1e-9 ? U / I : 0;
      let base = 0; R.forEach((r, i) => { if (!inside[i]) return; const l = dot(Z[i], w) - step * dot(Z[i], c); base += sig(l); });
      o.expect = base / n; o.diff = o.same - o.expect;
      if (o.hands >= 15 && n >= 30 && R.length - n >= 30) { o.p = tP(z, Math.max(5, all.size - 1)); o.z = z; }
    });
  }
  judge(out, hs.length); for (const o of out) { o.sure = o.level === 'sure'; o.hint = o.level === 'hint'; }
  return out;
}

/** Cases to look at: the clearest first (kdens sure, your choice rare with it), one per hand. */
function pick(list, n = 3) { const seen = new Set(); return list.sort((a, b) => b.w - a.w).filter(x => !seen.has(x.h.id) && seen.add(x.h.id)).slice(0, n); }
/** Cases from situation g: first those that show one of `want` ([{i, dir}]), then those with a difference that has a name; `skip` has the ones already on the page. */
export const casesIn = (hs, rowsOf, g, want = [], skip = new Set()) => pick(hs.flatMap(h => rowsOf(h).filter(r => !r.same && r.groups.includes(g) && !skip.has(h.id + ':' + r.k)).map(r => ({ h, r, w: r.top - r.p + (r.diff && want.some(q => r.diff.m[q.i] === q.dir) ? 1 : 0) + (r.diff && Object.keys(r.diff.m).length ? 0.5 : 0) }))));
/** The differences seen most often in situation g: [habit, times, times the other way]; those of a real habit (`known`: number -> direction) first. */
export function typical(hs, rowsOf, g, known = new Map()) {
  const t = HABITS.map(() => [0, 0]);
  for (const h of hs) for (const r of rowsOf(h)) if (r.diff && r.groups.includes(g)) for (const k in r.diff.m) t[k][r.diff.m[k] > 0 ? 0 : 1]++;
  return t.map(([a, b], i) => ({ i, dir: a >= b ? 1 : -1, n: Math.max(a, b), back: Math.min(a, b) })).filter(q => q.n >= 3 && q.n > 1.5 * q.back && (q.back || q.n >= 5))
    .sort((a, b) => (known.get(b.i) === b.dir) - (known.get(a.i) === a.dir) || (b.n - b.back) / Math.sqrt(b.n + b.back) - (a.n - a.back) / Math.sqrt(a.n + a.back)).slice(0, 2);
}
/**
 * What to work on. Anybody who is less careful than kdens drops fans and takes risks more often; that alone is no habit. So the discards
 * that are not kdens' are described by a choice among kdens' other favourites, weight = chance^g (g: your own carefulness, fitted), and a
 * habit is a difference you choose more or less often than that. The clearest one joins the description, then the rest is tested again, so
 * one habit does not show up under several names. Calls are counted against kdens' choice itself. Error over hands.
 * Every habit: more, less (times), dir, p, sure (after correcting for all habits), hint, cases.
 */
export function habits(rules, hs, cluster = h => h, rowsOf = h => spots(rules, h)) {
  const q = HABITS.map((h, i) => ({ ...h, i, more: 0, less: 0, sum: 0, by: new Map(), list: [[], []], p: null, sure: false, hint: false })), D = [];
  let n = 0;
  for (const h of hs) for (const r of rowsOf(h)) {
    if (!r.diff) continue;
    n++; const c = cluster(h);
    for (const k in r.diff.m) {
      const o = q[k], v = r.diff.m[k];
      v > 0 ? o.more++ : o.less++; o.list[v > 0 ? 0 : 1].push({ h, r, w: r.top - r.p + (o.fan && Math.min(...r.diff.far[AIMS.indexOf(o.fan)]) <= 4 ? 0.3 : 0) });
      if (o.claim) { o.sum += v; o.by.set(c, (o.by.get(c) || 0) + v); }
    }
    if (r.kind === 0 && r.diff.at >= 0 && r.diff.alts.length > 1) D.push({ c, at: r.diff.at, l: r.diff.alts.map(a => a[0]), m: r.diff.alts.map(a => a[1]) });
  }
  const chosen = [], f = (d, j, k) => k < 0 ? d.l[j] : d.m[j][k] || 0, groups = new Set(D.map(d => d.c)).size;
  /** Fits g and the chosen habits, then the score test of every other habit. */
  const test = () => {
    const K = [-1, ...chosen], th = K.map((_, i) => i ? 0 : 1); let M, E;
    const chances = d => { const u = d.l.map((_, j) => K.reduce((t, k, i) => t + th[i] * f(d, j, k), 0)), top = Math.max(...u), e = u.map(v => Math.exp(v - top)), s = e.reduce((a, b) => a + b); return e.map(v => v / s); };
    for (let it = 0; it < 9; it++) {
      M = K.map((_, i) => K.map((_, j) => i === j ? 1e-3 : 0)); const g = K.map(() => 0);
      E = D.map(d => { const p = chances(d), mu = K.map(k => p.reduce((t, v, j) => t + v * f(d, j, k), 0)); K.forEach((k, a) => { g[a] += f(d, d.at, k) - mu[a]; K.forEach((k2, b) => { M[a][b] += p.reduce((t, v, j) => t + v * f(d, j, k) * f(d, j, k2), 0) - mu[a] * mu[b]; }); }); return { p, mu }; });
      if (it < 8) solve(M, g).forEach((v, i) => { th[i] += Math.max(-1, Math.min(1, v)); });
    }
    return q.filter(o => !o.claim && !chosen.includes(o.i)).map(o => {
      let seen = 0; const cross = K.map(() => 0), parts = D.map((d, i) => { const { p, mu } = E[i]; let m = 0, any = false; d.l.forEach((_, j) => { const v = f(d, j, o.i); if (v) any = true; m += p[j] * v; }); if (any) { seen++; K.forEach((k, a) => { cross[a] += p.reduce((t, v, j) => t + v * f(d, j, k) * f(d, j, o.i), 0) - mu[a] * m; }); } return f(d, d.at, o.i) - m; });
      const w = solve(M, cross), by = new Map(); let U = 0;
      D.forEach((d, i) => { const u = parts[i] - K.reduce((t, k, a) => t + w[a] * (f(d, d.at, k) - E[i].mu[a]), 0); U += u; by.set(d.c, (by.get(d.c) || 0) + u); });
      let V = 0; for (const u of by.values()) V += u * u;
      return { o, U, p: seen >= 15 && V ? tP(U / Math.sqrt(V), groups - 1) : null };
    });
  };
  // certain: after correcting for all habits, and however often one looks
  const firm = o => { o.sure = steady(o.p, hs.length) * all < 0.05; o.hint = !o.sure && o.p < 0.05; };
  const all = q.filter(o => o.claim || o.more + o.less >= 10).length;
  for (const o of q) if (o.claim) {
    let V = 0; for (const u of o.by.values()) V += u * u;
    o.dir = o.sum >= 0 ? 1 : -1;
    if (o.by.size >= 12 && V) { o.p = tP(o.sum / Math.sqrt(V), o.by.size - 1); firm(o); }
  } else o.dir = o.more >= o.less ? 1 : -1;
  if (groups >= 12) for (let hints = 0; chosen.length < 8;) {
    const t = test().filter(x => x.p != null && x.o.more + x.o.less >= 10).sort((a, b) => a.p - b.p);
    for (const x of t) { x.o.p = x.p; x.o.dir = x.U >= 0 ? 1 : -1; }
    const x = t[0]; if (!x || x.p >= 0.05) break;
    if (x.p * all < 0.05 && !hints) firm(x.o); else if (hints++ < 3) x.o.hint = true; else break;
    chosen.push(x.o.i);
  }
  // Only what the plain counts show as well: a habit that appears through the correction alone could not be explained to anybody.
  for (const o of q) if (o.dir > 0 ? o.more <= o.less : o.less <= o.more) o.sure = o.hint = false;
  for (const o of q) { o.text = o.fan ? null : HABITS[o.i][o.dir > 0 ? 'more' : 'less']; o.cases = pick(o.list[o.dir > 0 ? 0 : 1]); delete o.list; delete o.by; }
  return { n, list: q };
}
const has = (r, id) => r.diff?.m[WHERE[id]] ?? 0, fanWay = (r, v) => AIMS.some(f => has(r, 'f' + f) === v), call = (a, ...k) => k.includes(decode(a).k), taken = a => call(a, 'chi', 'peng', 'gang');
/** Every choice that is not kdens' is of exactly one kind, the first that fits: so the kinds add up to the whole. [name, what it means, test] */
export const KINDS = [
  ['チー(kdensは見送り)', '鳴いて手は進みますが、役や待ちの形が狭くなることがあります。', r => r.kind && call(r.act, 'chi') && !taken(r.best)],
  ['ポン(kdensは見送り)', '順子の役や雀頭をなくしていないかが分かれ目です。', r => r.kind && call(r.act, 'peng', 'gang') && !taken(r.best)],
  ['見送り(kdensはチー)', '役が見えている手なら、鳴いて早める場面です。', r => r.kind && !taken(r.act) && call(r.best, 'chi')],
  ['見送り(kdensはポン)', '字牌や端の牌は、見送ると次がなかなか出ません。', r => r.kind && !taken(r.act) && call(r.best, 'peng', 'gang')],
  ['鳴き方が違った', 'どちらも鳴きましたが、使う牌が違います。', r => r.kind],
  ['手が遅れる牌を切った', 'kdensの切り方より、聴牌まで1枚以上遠くなりました。', r => has(r, 'slow') > 0],
  ['kdensより手を急いだ', 'kdensは役や安全のために、いったん手を戻しています。', r => has(r, 'slow') < 0],
  ['より危ない牌を切った', 'kdensの牌より、放銃率が3ポイント以上高い牌です。', r => has(r, 'risk') > 0],
  ['より安全な牌を切った', 'kdensの牌より、放銃率が3ポイント以上低い牌です。', r => has(r, 'risk') < 0],
  ['受け入れの狭い形にした', '手の進みは同じですが、有効牌が25%以上少なくなりました。', r => has(r, 'narrow') > 0],
  ['受け入れの広い形にした', '有効牌は増えましたが、kdensは別の役や形を見ています。', r => has(r, 'narrow') < 0],
  ['狙える役から離れた', '速さはほぼ同じですが、kdensが残した役が遠くなりました。', r => fanWay(r, 1)],
  ['見切られた役を残した', '速さはほぼ同じですが、kdensが見切った役を残しました。', r => fanWay(r, -1)],
  ['そのほかの打牌', '速さ、安全さ、役のどれもほぼ同じ、細かい違いです。', () => true],
];
export const kindOf = r => KINDS.findIndex(k => k[2](r));
/** What differing from kdens costs, in expected points a hand by the app's own estimates. Kinds and moments are parts of the same total. */
export function cost(rules, an, of) {
  const parts = [['打牌', r => !r.kind], ['鳴きの判断', r => r.kind], ['序盤(1〜5巡目)', (r, t) => t < 5], ['中盤(6〜10巡目)', (r, t) => t >= 5 && t < 10], ['終盤(11巡目〜)', (r, t) => t >= 10]], R = [], big = [], sorts = KINDS.map(([name, text]) => ({ name, text, times: 0, est: 0, off: 0, hands: new Set(), list: [] })), part = parts.map(() => 0); let all = 0, est = 0, off = 0;
  for (const h of an) { const x = parts.map(() => 0), y = KINDS.map(() => 0); let s = 0, seen = false; for (const r of spots(rules, h)) { if (r.same) { seen = true; continue; } all++; const q = kindOf(r), o = sorts[q]; o.times++; if (r.loss == null) continue; est++; o.est++; o.hands.add(h); o.list.push({ h, r }); y[q] += r.loss; seen = true; s += r.loss; o.off += r.tilt; off += r.tilt; parts.forEach(([, f], i) => { if (f(r, r.turn)) { x[i] += r.loss; part[i] += r.tilt; } }); big.push({ h, r }); } if (seen) R.push([of(h), s, x, y]); }
  // the range: chance between hands, and how well the estimates' own lean (TILT) is known
  const g = (f, w) => { const o = gap(R.map(x => [x[0], f(x), 1])); if (!(o.se > 0)) return { ...o, p: null }; const t = (o.hi - o.me) / o.se, sys = w * TILT.sure / R.length, se = Math.hypot(o.se, sys); return { ...o, se, lo: o.me - t * se, hi: o.me + t * se, pv: 0, p: R.length >= 20 ? normalP(Math.abs(o.me) / se * 1.96 / t) : null }; };
  const once = l => { const seen = new Set(); return l.filter(c => !seen.has(c.h.id) && seen.add(c.h.id)); };
  sorts.forEach((o, i) => { Object.assign(o, g(x => x[3][i], o.off)); const l = o.list.sort((a, b) => b.r.loss - a.r.loss); o.each = o.est ? l.reduce((t, c) => t + c.r.loss, 0) / o.est : null; o.up = l.filter(c => c.r.loss < 0).length; o.down = l.filter(c => c.r.loss > 0).length; if (o.hands.size < 10) o.p = null; o.bad = once(l.filter(c => c.r.loss >= 0.5)).slice(0, 3); o.good = once(l.filter(c => c.r.loss <= -0.5).reverse()).slice(0, 3); o.hands = o.hands.size; delete o.list; });
  return { kinds: judge(sorts, an.length).filter(o => o.times), n: R.length, all, est, total: judge([g(x => x[1], off)], an.length)[0], list: judge(parts.map(([name], i) => ({ name, ...g(x => x[2][i], part[i]) })), an.length), big: big.sort((a, b) => b.r.loss - a.r.loss).slice(0, 15) };
}
