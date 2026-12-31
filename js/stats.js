// Pure statistics over saved hands. A hand record's scores are indexed by seat wind; rec.seat is the player.
import { summary, danger } from './analysis.js';
import { replay } from './engine.js';

export function describe(xs) {
  const n = xs.length;
  if (!n) return { n, mean: null, sd: null, lo: null, hi: null, p: null };
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  if (n < 2) return { n, mean, sd: null, lo: null, hi: null, p: null };
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)), se = sd / Math.sqrt(n), t = tCrit(n - 1);
  return { n, mean, sd, lo: mean - t * se, hi: mean + t * se, p: se ? tP(mean / se, n - 1) : mean ? 0 : 1 };
}
/** Two-sided p-value of Student's t through the regularised incomplete beta function. */
export function tP(t, v) { return beta(v / (v + t * t), v / 2, 0.5); }
/** Standard normal distribution function. */
const normal = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = Math.exp(-z * z / 2) / 2.5066282746310005 * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - d : d; };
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
/**
 * How far apart players really are, in points per hand (standard deviation of the true edge, centred on "equal").
 * Among 121 players in 38,281 Botzone games it is 5.2 with the sample bots and 2.3 without the weakest quarter.
 */
const SKILL = 3;
/** Certainty needed for a verdict; 0.99 because the page is looked at again and again while hands add up. */
const SURE = 0.99;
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
    if (!out.se || se < out.se) out = { n, mean: a, se, v, lo: a - tCrit(v) * se, hi: a + tCrit(v) * se, luck: true, saved: 1 - (se / (raw.sd / Math.sqrt(n))) ** 2 };
  }
  if (!out.se) return { ...out, raw: out.mean, p: null, level: 'none' };
  // Real edges are small, so a big average over few hands is mostly luck: combine it with what is known beforehand.
  const t = tCrit(out.v) / 1.96, post = (m, se) => { const k = SKILL ** 2 / (SKILL ** 2 + se * se); return { mean: k * m, sd: Math.sqrt(k) * se }; };
  const q = post(out.mean, out.se * t), p = normal(q.mean / q.sd), lo = q.mean - 1.96 * q.sd, hi = q.mean + 1.96 * q.sd;
  const level = out.n < 20 ? 'none' : p >= SURE ? 'you' : p <= 1 - SURE ? 'ai' : lo > -2 && hi < 2 ? 'even' : p >= 0.9 ? 'you?' : p <= 0.1 ? 'ai?' : 'open';
  // Hands until it would be clear if the estimate is the truth.
  let need = null;
  for (let n = out.n; n < 40000 && need == null; n = Math.ceil(n * 1.03)) { const z = post(q.mean, out.se * Math.sqrt(out.n / n)); if (Math.abs(z.mean) >= 2.326 * z.sd) need = n; }
  return { ...out, raw: out.mean, mean: q.mean, lo, hi, p, level, need };
}

const cache = new Map();
/** Per relative seat: open melds, first ready turn and the winning turn, counted in own discards. */
export function facts(rules, rec) {
  let f = cache.get(rec.id);
  if (f) return f;
  const ready = [null, null, null, null];
  const h = replay(rules, rec, (h, c) => {
    if (h.phase !== 'self') return;
    const p = h.turn, a = c[p];
    if (ready[p] != null || a < 2 || a >= 36) return;
    const hand = h.hands[p].slice(); hand.splice(hand.indexOf(a - 2), 1);
    if (rules.shanten(hand).n === 0) ready[p] = h.rivers[p].length + 1;
  });
  f = [0, 1, 2, 3].map(j => { const p = (rec.seat + j) % 4; return { open: h.packs[p].filter(k => !k.hidden).length, ready: ready[p], turn: h.rivers[p].length }; });
  cache.set(rec.id, f);
  return f;
}
/** Averages of facts(), you against the three kdens. */
export function style(rules, hs) {
  const z = () => ({ n: 0, called: 0, melds: 0, ready: 0, readyTurn: 0, wins: 0, winTurn: 0, closed: 0 }), out = [z(), z()];
  for (const h of hs) facts(rules, h).forEach((f, j) => {
    const o = out[j ? 1 : 0];
    o.n++; o.melds += f.open; if (f.open) o.called++;
    if (f.ready != null) { o.ready++; o.readyTurn += f.ready; }
    if (h.result.winner === (h.seat + j) % 4) { o.wins++; o.winTurn += f.turn + 1; if (!f.open) o.closed++; }
  });
  const [me, ai] = out.map(o => ({ called: wilson(o.called, o.n), melds: o.melds / o.n, ready: wilson(o.ready, o.n), readyTurn: o.ready ? o.readyTurn / o.ready : null, winTurn: o.wins ? o.winTurn / o.wins : null, closed: wilson(o.closed, o.wins) }));
  return { me, ai };
}

function tCrit(v) {
  let lo = 0, hi = 700;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (tP(m, v) > 0.05) lo = m; else hi = m; }
  return lo;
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
    fans: [...fans].map(([id, [me, ai]]) => ({ id, me, ai, p: fisherP(me, wins.length, ai, aiWins.length) })), wins: wins.length, aiWins: aiWins.length,
    bands: BANDS.map(([a, b], i) => ({ a, b, me: band(wins)[i], ai: band(aiWins)[i] })),
    edge: edge(hs), share: { win: { ...wilson(wins.length, wins.length + aiWins.length), p: binomP(wins.length, wins.length + aiWins.length, 0.25) }, lose: { ...wilson(lost.length, rons), p: binomP(lost.length, rons, 0.25) } },
    risk: hs.reduce((t, h) => { if (h.an?.v >= 2) { const x = danger(h.an); t.n++; t.me += x.me; t.ai += x.ai; if (h.result.type === 'ron' && h.result.from === h.seat) t.hit++; } return t; }, { n: 0, me: 0, ai: 0, hit: 0 }),
    duel: { ...D,
      me: an.map(h => me += h.result.scores[h.seat]), ai: an.map(h => sh += h.an.shadow.result.scores[h.seat]) },
    agree: { hands: an.length, n: sums.reduce((a, s) => a + s.n, 0), rate: wilson(sums.reduce((a, s) => a + s.match, 0), sums.reduce((a, s) => a + s.n, 0)),
      far: sums.reduce((a, s) => a + s.far, 0), kinds, trend: sums.map(s => s.rate) },
    matches: { n: done.length, ranks: [1, 2, 3, 4].map(r => done.filter(m => m.rank === r).length), rank: avg(done.map(m => m.rank)), tp: avg(done.map(m => m.tp)) },
  };
}
