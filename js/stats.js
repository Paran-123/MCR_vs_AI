// Pure statistics over saved hands. A hand record's scores are indexed by seat wind; rec.seat is the player.
import { summary } from './analysis.js';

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
  const fans = new Map();
  for (const h of wins) for (const [id] of h.result.fans) fans.set(id, (fans.get(id) ?? 0) + 1);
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
    loss: avg(lost.map(h => h.result.fan)),
    seats: [0, 1, 2, 3].map(s => describe(hs.filter(h => h.seat === s).map(h => h.result.scores[s]))),
    fans: [...fans].sort((a, b) => b[1] - a[1]), wins: wins.length,
    duel: { ...D, need: D.sd && D.mean ? Math.ceil((1.96 * D.sd / D.mean) ** 2) : null,
      me: an.map(h => me += h.result.scores[h.seat]), ai: an.map(h => sh += h.an.shadow.result.scores[h.seat]) },
    agree: { hands: an.length, n: sums.reduce((a, s) => a + s.n, 0), rate: wilson(sums.reduce((a, s) => a + s.match, 0), sums.reduce((a, s) => a + s.n, 0)),
      far: sums.reduce((a, s) => a + s.far, 0), kinds, trend: sums.map(s => s.rate) },
    matches: { n: done.length, ranks: [1, 2, 3, 4].map(r => done.filter(m => m.rank === r).length), rank: avg(done.map(m => m.rank)), tp: avg(done.map(m => m.tp)) },
  };
}
