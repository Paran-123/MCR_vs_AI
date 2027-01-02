// Pure statistics over saved hands. A hand record's scores are indexed by seat wind; rec.seat is the player.
import { summary } from './analysis.js?v=b8b4031e';
import { wins8 } from './outlook.js?v=b8b4031e';
import { features } from './calls.js?v=b8b4031e';
import { replay } from './engine.js?v=b8b4031e';

export function describe(xs) {
  const n = xs.length;
  if (!n) return { n, mean: null, sd: null, lo: null, hi: null, p: null };
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  if (n < 2) return { n, mean, sd: null, lo: null, hi: null, p: null };
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)), se = sd / Math.sqrt(n), t = tOf(n - 1);
  return { n, mean, sd, lo: mean - t * se, hi: mean + t * se, p: se ? tP(mean / se, n - 1) : mean ? 0 : 1 };
}
/** Two-sided p-value of Student's t through the regularised incomplete beta function. */
export function tP(t, v) { return beta(v / (v + t * t), v / 2, 0.5); }
/** Two-sided exact p-value (Fisher) for a of n against b of m. */
export function fisherP(a, n, b, m) {
  if (!n || !m) return 1;
  const k = a + b, C = (x, y) => lgamma(x + 1) - lgamma(y + 1) - lgamma(x - y + 1), l = i => C(n, i) + C(m, k - i) - C(n + m, k), at = l(a) + 1e-7;
  let p = 0;
  for (let i = Math.max(0, k - m); i <= Math.min(n, k); i++) { const x = l(i); if (x <= at) p += Math.exp(x); }
  return Math.min(1, p);
}
/** Two-sided exact p-value for k successes in n when each has chance q. */
export function binomP(k, n, q) {
  if (!n) return 1;
  const l = i => lgamma(n + 1) - lgamma(i + 1) - lgamma(n - i + 1) + i * Math.log(q) + (n - i) * Math.log(1 - q), at = l(k) + 1e-7;
  let p = 0;
  for (let i = 0; i <= n; i++) { const x = l(i); if (x <= at) p += Math.exp(x); }
  return Math.min(1, p);
}
const mean = x => x.reduce((a, b) => a + b, 0) / x.length;
/** t for a two-sided level. */
export function tOf(v, a = 0.05) { let lo = 0, hi = 2000; for (let i = 0; i < 70; i++) { const m = (lo + hi) / 2; tP(m, v) > a ? lo = m : hi = m; } return lo; }
/** The standard normal value a two-sided p stands for. */
export function zOf(p) { const l = Math.log(Math.max(p, 1e-300)); let lo = 0, hi = 40; for (let i = 0; i < 60; i++) { const z = (lo + hi) / 2; lnTail(z) > l ? lo = z : hi = z; } return lo; }
/** Two-sided p of a standard normal value. */
export const normalP = z => Math.exp(lnTail(Math.abs(z)));
function lnTail(z) { const x = z / Math.SQRT2, t = 1 / (1 + 0.5 * x); return Math.log(t) - x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))); }   // log of both tails
/** The page is looked at again and again while data come in, and an ordinary p then finds a "difference" sooner or later. This one stays
 *  right however often one looks (a normal mixture over the unknown difference; most sensitive around KEEP hands). */
export const KEEP = 100;
export const steady = (p, n) => p == null || !n ? null : Math.min(1, Math.sqrt(1 + n / KEEP) * Math.exp(-(zOf(p) ** 2) / 2 * n / (n + KEEP)));
/** How many standard errors the matching 95% range is wide, to each side. */
export const wide = n => Math.sqrt((n + KEEP) / n * (2 * Math.log(20) + Math.log(1 + n / KEEP)));
const holm = (list, key, out) => { let top = 0; const t = list.filter(x => x[key] != null).sort((a, b) => a[key] - b[key]); t.forEach((x, i) => { x[out] = top = Math.max(top, Math.min(1, x[key] * (t.length - i))); }); };
/** With many comparisons some look special by chance, so p is corrected for all in the list (Holm). n: the hands behind it. near: a difference
 *  too small to matter. times: how many such lists one could have looked at
 *  (any two people out of many). level: 'sure' (holds however often one looks), 'hint', 'same' (the whole range is smaller than near), 'open', or 'few'. */
export function judge(list, n, times = 1) {
  for (const x of list) x.look = steady(x.p, n);
  holm(list, 'p', 'adj'); holm(list, 'look', 'firm');
  if (times > 1) for (const x of list) if (x.p != null) { x.adj = Math.min(1, x.adj * times); x.firm = Math.min(1, x.firm * times); }
  for (const x of list) x.level = x.p == null ? 'few' : x.firm < 0.05 ? 'sure' : x.near && x.lo > -x.near && x.hi < x.near ? 'same' : x.p < 0.05 ? 'hint' : 'open';
  return list;
}
/** Hands needed to see a difference of d, four times out of five, if the error keeps shrinking as it does. */
export const need = (se, n, d, tests = 1) => se > 0 && d > 0 ? n * ((zOf(0.05 / tests) + 0.8416) * se / d) ** 2 : null;
/** rows: [cluster, a, b, c, d]. a/b against c/d (without c, d: against 0), with the error from leaving out one cluster at a time. */
export function gap(rows) {
  const by = new Map(), T = [0, 0, 0, 0], two = rows[0]?.length > 3; let n2 = 0, n = 0;
  for (const [c, ...x] of rows) { let g = by.get(c); if (!g) by.set(c, g = [0, 0, 0, 0]); for (let i = 0; i < x.length; i++) { g[i] += +x[i]; T[i] += +x[i]; } }
  const f = (a, b, c, d) => a / b - (two ? c / d : 0), out = { me: T[1] ? T[0] / T[1] : null, ai: two && T[3] ? T[2] / T[3] : null, n: T[1], m: T[3], got: T[0], its: T[2], diff: null, se: null };
  if (!T[1] || two && !T[3]) return out;
  out.diff = f(...T);
  const e = []; for (const g of by.values()) { const x = T.map((t, i) => t - g[i]); if (!x[1] || two && !x[3]) return out; e.push(f(...x)); const w = g[1] + g[3]; n += w; n2 += w * w; }
  const k = e.length, m = mean(e); if (k < 2) return out;
  out.se = Math.sqrt((k - 1) / k * e.reduce((t, x) => t + (x - m) ** 2, 0));
  const v = Math.max(1, Math.min(k, n * n / n2) - 1), t = tOf(v); out.lo = out.diff - t * out.se; out.hi = out.diff + t * out.se; out.pv = out.se > 0 ? tP(out.diff / out.se, v) : 1;
  return out;
}

/**
 * How far apart players really are, in points per hand (standard deviation of the true edge, centred on "equal").
 * Among 121 players in 38,281 Botzone games it is 5.2 with the sample bots and 2.3 without the weakest quarter; people are in between.
 */
const SKILL = 4;
/** What to think of a mean with its error, together with what is known beforehand: real edges are small, so a big average over few hands is
 *  mostly luck. But somebody can be far off, so the tails are heavy (Student's t, 3 degrees of freedom): with enough hands the data decide. */
export function belief(m, se, v) {
  const R = Math.max(40, Math.abs(m) + 8 * se), N = 4000, w = new Float64Array(N + 1), x = i => R * (2 * i / N - 1), l = i => -(v + 1) / 2 * Math.log1p(((m - x(i)) / se) ** 2 / v) - 2 * Math.log1p((x(i) / SKILL) ** 2 / 3);
  let top = -Infinity, W = 0, M = 0, up = 0; for (let i = 0; i <= N; i++) top = Math.max(top, w[i] = l(i));
  for (let i = 0; i <= N; i++) { w[i] = Math.exp(w[i] - top); W += w[i]; M += w[i] * x(i); if (i > N / 2) up += w[i]; else if (i === N / 2) up += w[i] / 2; }
  const at = q => { let t = 0; for (let i = 0; i <= N; i++) if ((t += w[i]) >= q * W) return x(i); return R; };
  return { mean: M / W, lo: at(0.025), hi: at(0.975), p: up / W };
}
/**
 * Your edge over a fourth kdens, in points per hand. Four equal players average 0, so your own mean is an estimate.
 * Where a hand was reviewed, kdens' score with the same tiles (its mean over many hands is 0 too) measures the luck of the
 * deal; regressing it out gives the same quantity with less noise. The intercept of y = a + b*s is the edge.
 */
export function edge(hs) {
  const an = hs.filter(h => h.an), raw = describe(hs.map(h => h.result.scores[h.seat]));
  const n = an.length;
  let out = { ...raw, se: raw.sd && raw.sd / Math.sqrt(raw.n), v: raw.n - 1, luck: false };
  if (n >= 20 && n >= hs.length * 0.6) {
    const y = an.map(h => h.result.scores[h.seat]), s = an.map(h => h.an.shadow.result.scores[h.seat]);
    const my = y.reduce((a, b) => a + b) / n, ms = s.reduce((a, b) => a + b) / n;
    let ss = 0, sy = 0;
    for (let i = 0; i < n; i++) { ss += (s[i] - ms) ** 2; sy += (s[i] - ms) * (y[i] - my); }
    const b = ss ? sy / ss : 0, a = my - b * ms, v = n - 2;
    const se = Math.sqrt(y.reduce((t, yi, i) => t + (yi - a - b * s[i]) ** 2, 0) / v * (1 / n + (ss ? ms * ms / ss : 0)));
    if (!out.se || se < out.se) out = { n, mean: a, se, v, lo: a - tOf(v) * se, hi: a + tOf(v) * se, luck: true, saved: 1 - (se / (raw.sd / Math.sqrt(n))) ** 2 };
  }
  if (!out.se) return { ...out, raw: out.mean, p: null, level: 'none' };
  // A verdict needs both: the belief, and a test that stays right however often one looks (`steady`).
  const q = belief(out.mean, out.se, out.v), { p, lo, hi } = q, look = steady(tP(out.mean / out.se, out.v), out.n), far = look < 0.05;
  const level = out.n < 20 ? 'none' : far && p >= 0.99 ? 'you' : far && p <= 0.01 ? 'ai' : lo > -2 && hi < 2 ? 'even' : p >= 0.9 ? 'you?' : p <= 0.1 ? 'ai?' : 'open';
  // Hands until it would be clear if the estimate is the truth.
  let need = null;
  for (let n = out.n; n < 40000 && need == null; n = Math.ceil(n * 1.03)) if (Math.abs(q.mean) > wide(n) * out.se * Math.sqrt(out.n / n)) need = n;
  return { ...out, raw: out.mean, mean: q.mean, lo, hi, p, level, need };
}

export const factCache = new Map();
let models = null;
/** The networks of models.js, for the copies expected in the walls. To be given before the first facts(). */
export const setModels = m => { models = m; };
/** Per relative seat: shanten of the dealt hand, open melds (sets: chows, pungs, kongs; an added kong is a kong), first ready turn and the last turn, counted in own discards. wait: the first time the
 *  hand is ready to win with 8 fan, [turn, unseen copies, copies expected in the walls or null, copies really there, kinds], or null. */
export function facts(rules, rec) {
  let f = factCache.get(rec.id);
  if (f) return f;
  const ready = [null, null, null, null], wait = [null, null, null, null];
  let start;
  const h = replay(rules, rec, (h, c) => {
    start ??= h.hands.map((x, q) => rules.shanten(q === h.turn ? x.slice(0, -1) : x).n);
    if (h.phase !== 'self') return;
    const p = h.turn, a = c[p];
    if (wait[p] || a < 2 || a >= 36) return;
    const hand = h.hands[p].slice(); hand.splice(hand.indexOf(a - 2), 1);
    if (!rules.waits(hand)) return;
    ready[p] ??= h.rivers[p].length + 1;
    const w = wins8(rules, h, p, hand); if (!w.length) return;
    const ts = w.map(x => x[0]), wall = h.walls.flat(), held = h.hands.reduce((s, x, i) => s + (i === p ? 0 : x.length), 0), q = models?.inWalls(features(h, p, ts), wall.length, held);
    wait[p] = [h.rivers[p].length + 1, w.reduce((s, x) => s + x[1], 0), q ? w.reduce((s, x, i) => s + x[1] * q[i], 0) : null, wall.filter(x => ts.includes(x)).length, ts.length];
  });
  f = [0, 1, 2, 3].map(j => { const p = (rec.seat + j) % 4; return { start: start[p], open: h.packs[p].filter(k => !k.hidden).length, sets: [1, 2, 3].map(t => h.packs[p].filter(k => !k.hidden && k.t === t).length), ready: ready[p], wait: wait[p], turn: h.rivers[p].length }; });
  factCache.set(rec.id, f);
  return f;
}
function lgamma(x) {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953];
  let y = x, s = 1.000000000190015;
  const q = x + 5.5;
  for (const k of c) s += k / ++y;
  return (x + 0.5) * Math.log(q) - q + Math.log(2.5066282746310005 * s / x);
}
function beta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const f = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? f * cf(x, a, b) / a : 1 - f * cf(1 - x, b, a) / b;
}
function cf(x, a, b) {
  const tiny = 1e-300, fix = v => Math.abs(v) < tiny ? tiny : v;
  let c = 1, d = 1 / fix(1 - (a + b) * x / (a + 1)), h = d;
  for (let m = 1; m < 300; m++) {
    let k = m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m));
    d = 1 / fix(1 + k * d); c = fix(1 + k / c); h *= d * c;
    k = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 / fix(1 + k * d); c = fix(1 + k / c);
    h *= d * c;
    if (Math.abs(d * c - 1) < 1e-12) break;
  }
  return h;
}
/** Wilson 95% interval for k successes in n. */
export function wilson(k, n) {
  if (!n) return { k, n, r: null, lo: null, hi: null };
  const z = 1.959964, r = k / n, q = 1 + z * z / n, m = (r + z * z / (2 * n)) / q, w = z * Math.sqrt(r * (1 - r) / n + z * z / (4 * n * n)) / q;
  return { k, n, r, lo: Math.max(0, m - w), hi: Math.min(1, m + w) };
}

/** Finished matches with final totals by relative position (0 = you, 1 = next player ...). */
/** The lengths a game can have, in hands, and what they are called. 4 is found only in older records. */
export const LEN = { 1: '1局', 4: '4局戦', 8: '半荘戦', 16: '一荘戦' }, LENS = [1, 4, 8, 16];
export function matches(recs) {
  const by = new Map();
  for (const r of recs) { if (!by.has(r.match)) by.set(r.match, []); by.get(r.match).push(r); }
  return [...by].map(([id, hs]) => {
    hs.sort((a, b) => a.no - b.no);
    const total = [0, 0, 0, 0];
    for (const h of hs) for (let j = 0; j < 4; j++) total[j] += h.result.scores[(h.seat + j) % 4];
    const above = total.filter(x => x > total[0]).length, tied = total.filter(x => x === total[0]).length;
    // MCR table points 4-2-1-0, shared on ties
    const tp = [4, 2, 1, 0].slice(above, above + tied).reduce((a, b) => a + b, 0) / tied;
    return { id, hands: hs, len: hs[0].len, at: hs[0].at, total, rank: above + 1, tp, done: hs.length >= hs[0].len };
  }).sort((a, b) => b.at - a.at);
}

export function compute(recs) {
  const hs = [...recs].sort((a, b) => a.at - b.at), n = hs.length;
  const mine = hs.map(h => h.result.scores[h.seat]);
  const side = f => {                       // you, and the three kdens seats pooled
    let me = 0, them = 0;
    for (const h of hs) for (let j = 0; j < 4; j++) if (f(h.result, (h.seat + j) % 4)) j ? them++ : me++;
    return { me: wilson(me, n), ai: wilson(them, n * 3) };
  };
  const win = (r, s) => r.winner === s, avg = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  const wins = hs.filter(h => win(h.result, h.seat)), aiWins = hs.filter(h => h.result.type !== 'draw' && !win(h.result, h.seat));
  const lost = hs.filter(h => h.result.type === 'ron' && h.result.from === h.seat);
  // Fans of every win: [yours, the three kdens' together], compared as shares of your wins and of theirs.
  const fans = new Map();
  for (const h of hs) if (h.result.type !== 'draw') { const j = win(h.result, h.seat) ? 0 : 1; for (const [id] of h.result.fans) { if (!fans.has(id)) fans.set(id, [0, 0]); fans.get(id)[j]++; } }
  const BANDS = [[8, 9], [10, 15], [16, 23], [24, 31], [32, 63], [64, 999]], band = l => BANDS.map(([a, b]) => l.filter(h => h.result.fan >= a && h.result.fan <= b).length);
  const rons = hs.filter(h => h.result.type === 'ron').length;
  const an = hs.filter(h => h.an), sums = an.map(h => summary(h.an));
  const diff = an.map(h => h.result.scores[h.seat] - h.an.shadow.result.scores[h.seat]);
  const D = describe(diff);
  let c = 0, me = 0, sh = 0;
  const kinds = { play: [0, 0], claim: [0, 0] };
  for (const h of an) for (const x of h.an.d) {
    const k = x.t.some(([a]) => a === 0) || x.a === 0 ? 'claim' : 'play';
    kinds[k][1]++; if (x.a === x.t[0][0]) kinds[k][0]++;
  }
  const all = matches(hs), done = all.filter(m => m.done && m.len > 1);
  return {
    n, total: mine.reduce((a, b) => a + b, 0), score: describe(mine), mine,
    curve: mine.map(x => c += x),
    win: side((r, s) => win(r, s)), tsumo: side((r, s) => r.type === 'tsumo' && r.winner === s),
    dealin: side((r, s) => r.type === 'ron' && r.from === s), draw: wilson(hs.filter(h => h.result.type === 'draw').length, n),
    winFan: { me: avg(wins.map(h => h.result.fan)), ai: avg(aiWins.map(h => h.result.fan)) },
    loss: avg(lost.map(h => h.result.fan)), lossAi: avg(hs.filter(h => h.result.type === 'ron' && h.result.from !== h.seat).map(h => h.result.fan)),
    seats: [0, 1, 2, 3].map(s => describe(hs.filter(h => h.seat === s).map(h => h.result.scores[s]))),
    fans: judge([...fans].map(([id, [me, ai]]) => ({ id, me, ai, p: me + ai >= 10 && wins.length >= 10 ? fisherP(me, wins.length, ai, aiWins.length) : null })), n), wins: wins.length, aiWins: aiWins.length,
    bands: BANDS.map(([a, b], i) => ({ a, b, me: band(wins)[i], ai: band(aiWins)[i] })),
    edge: edge(hs), share: (([win, lose]) => ({ win, lose }))(judge([[wins.length, wins.length + aiWins.length], [lost.length, rons]].map(([k, m]) => ({ ...wilson(k, m), p: m >= 10 ? binomP(k, m, 0.25) : null })), n)),
    duel: { ...D,
      me: an.map(h => me += h.result.scores[h.seat]), ai: an.map(h => sh += h.an.shadow.result.scores[h.seat]) },
    agree: { hands: an.length, n: sums.reduce((a, s) => a + s.n, 0), rate: wilson(sums.reduce((a, s) => a + s.match, 0), sums.reduce((a, s) => a + s.n, 0)),
      far: sums.reduce((a, s) => a + s.far, 0), kinds, trend: sums.map(s => s.rate) },
    matches: { n: done.length, ranks: [1, 2, 3, 4].map(r => done.filter(m => m.rank === r).length), rank: avg(done.map(m => m.rank)), tp: avg(done.map(m => m.tp)) },
  };
}
