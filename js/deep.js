// The finer comparisons of the statistics page: you against the three kdens at your table.
import { describe, wilson, facts, tP, normalP, gap, judge, need, tOf } from './stats.js?v=b8b4031e';
import { riskOf, winOf } from './analysis.js?v=b8b4031e';
import { decode, A } from './engine.js?v=b8b4031e';
import { WAITS } from './ref.js?v=b8b4031e';

const ron = r => r.type === 'ron', lose = (r, s) => ron(r) && r.from === s;
/** Name, kind (r rate, m mean), which way is good (1, -1, 0 neither), decimals, and [amount, out of] for one seat of one hand. */
export const METRICS = [
  ['和了率', 'r', 1, 1, (r, s) => [r.winner === s, 1]],
  ['うちツモ和了', 'r', 1, 1, (r, s) => [r.type === 'tsumo' && r.winner === s, 1]],
  ['放銃率', 'r', -1, 1, (r, s) => [lose(r, s), 1]],
  ['平均和了番数', 'm', 1, 1, (r, s) => r.winner === s ? [r.fan, 1] : [0, 0]],
  ['平均放銃番数', 'm', -1, 1, (r, s) => lose(r, s) ? [r.fan, 1] : [0, 0]],
  ['聴牌した局', 'r', 1, 1, (r, s, f) => [f.ready != null, 1]],
  ['聴牌の巡目', 'm', -1, 1, (r, s, f) => f.ready != null ? [f.ready, 1] : [0, 0]],
  ['8番の聴牌の待ち枚数', 'm', 1, 2, (r, s, f) => f.wait ? [f.wait[1], 1] : [0, 0]],
  ['8番の聴牌からの和了率', 'r', 1, 1, (r, s, f) => f.wait ? [r.winner === s, 1] : [0, 0]],
  ['聴牌前の放銃率', 'r', -1, 1, (r, s, f) => f.ready == null ? [lose(r, s), 1] : [0, 0]],
  ['聴牌後の放銃率', 'r', -1, 1, (r, s, f) => f.ready != null ? [lose(r, s), 1] : [0, 0]],
  ['和了の巡目', 'm', 0, 1, (r, s, f) => r.winner === s ? [f.turn + 1, 1] : [0, 0]],
  ['副露率', 'r', 0, 1, (r, s, f) => [f.open > 0, 1]],
  ['平均副露数', 'm', 0, 2, (r, s, f) => [f.open, 1]],
  ['和了のうち門前', 'r', 0, 1, (r, s, f) => r.winner === s ? [!f.open, 1] : [0, 0]],
  ['配牌の向聴数', 'm', 0, 2, (r, s, f) => [f.start, 1]],
];

/**
 * Exact in idea: if you played like kdens, any of the four seats of a hand could have been yours. So "you" is drawn at
 * random among the four many times, and p is how often a gap at least as big as the real one appears. It needs no
 * assumption about distributions, and respects that only one player can win a hand.
 */
export function compare(rules, hs, runs) {
  const n = hs.length, K = METRICS.length, num = METRICS.map(() => new Float64Array(n * 4)), den = METRICS.map(() => new Float64Array(n * 4));
  hs.forEach((h, i) => facts(rules, h).forEach((f, j) => METRICS.forEach((m, k) => { const [a, b] = m[4](h.result, (h.seat + j) % 4, f); num[k][i * 4 + j] = +a; den[k][i * 4 + j] = b; })));
  runs ??= Math.round(Math.max(1000, Math.min(4000, 3e6 / n)));
  const tot = num.map((x, k) => [x.reduce((a, b) => a + b, 0), den[k].reduce((a, b) => a + b, 0)]);
  const step = (k, a, b) => b && tot[k][1] - b ? a / b - (tot[k][0] - a) / (tot[k][1] - b) : null;
  const mine = METRICS.map((_, k) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { a += num[k][i * 4]; b += den[k][i * 4]; } return [a, b]; });
  const real = mine.map(([a, b], k) => step(k, a, b)), hit = new Array(K).fill(0), done = new Array(K).fill(0), m1 = new Float64Array(K), m2 = new Float64Array(K);
  let s = 20260601; const pick = new Uint8Array(n);
  const round = (ks, times) => { for (let r = 0; r < times; r++) {
    for (let i = 0; i < n; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; pick[i] = s >>> 9 & 3; }
    for (const k of ks) {
      let a = 0, b = 0; const x = num[k], y = den[k];
      for (let i = 0; i < n; i++) { const q = i * 4 + pick[i]; a += x[q]; b += y[q]; }
      const g = step(k, a, b);
      if (g != null) { m1[k] += g; m2[k] += g * g; }
      if (g == null || Math.abs(g) >= Math.abs(real[k]) - 1e-9) hit[k]++;
    }
  } for (const k of ks) done[k] += times; };
  round(METRICS.map((_, k) => k), runs);
  // Rare ones are counted longer, since a correction for many comparisons needs small numbers to be right.
  const rare = METRICS.map((_, k) => k).filter(k => hit[k] < 20 && real[k] != null); if (rare.length) round(rare, Math.round(Math.min(60000, 6e7 / n / rare.length)));
  // Never seen at all: the tail of the same draws, with a fifth taken off the distance because such tails can be heavier than normal.
  const pOf = k => hit[k] ? (1 + hit[k]) / (1 + done[k]) : Math.min(1 / (1 + done[k]), normalP(0.8 * (real[k] - m1[k] / done[k]) / Math.sqrt(m2[k] / done[k] - (m1[k] / done[k]) ** 2)));
  const out = METRICS.map(([name, kind, good, d], k) => {
    const [a, b] = mine[k], e = tot[k][1] - b, enough = n >= 20 && b >= 10 && e >= 10, x = num[k], y = den[k], luck = name === '配牌の向聴数';
    const o = gap(hs.map((_, i) => { const q = i * 4; return [i, x[q], y[q], x[q + 1] + x[q + 2] + x[q + 3], y[q + 1] + y[q + 2] + y[q + 3]]; }));
    return { name, kind, good, d, luck, ...o, meN: b, aiN: e, near: o.ai ? Math.abs(o.ai) * 0.1 : null, need: enough ? need(o.se, n, Math.abs(o.ai) * 0.1) : null, p: enough && real[k] != null && !luck ? pOf(k) : null };   // the deal is luck, so it is not one of the findings
  });
  return judge(out, n);
}

/** Where points come from, per hand. The rows add up to the average score, for you and for kdens. */
export const FLOW = ['ツモ和了', 'ロン和了', '放銃', 'ほかの人のツモ', 'ほかの人どうしのロン'];
export function flow(hs) {
  const kind = (r, s) => r.type === 'draw' ? -1 : r.winner === s ? +ron(r) : !ron(r) ? 3 : r.from === s ? 2 : 4, n = hs.length;
  return judge(FLOW.map((name, k) => {
    let a = 0, b = 0;
    const o = gap(hs.map((h, i) => { let x = 0, y = 0; for (let j = 0; j < 4; j++) { const s = (h.seat + j) % 4; if (kind(h.result, s) !== k) continue; const v = h.result.scores[s]; if (j) { y += v; b++; } else { x += v; a++; } } return [i, x, 1, y, 3]; }));
    return { name, ...o, meRate: a / n, aiRate: b / n / 3, p: n >= 20 && a + b >= 10 && o.se ? o.pv : null };
  }), n);
}

/** Chance (in %) of having won, or become ready, by each own turn: [you, kdens]. */
export function pace(rules, hs, what) {
  const T = 20, c = [new Float64Array(T + 1), new Float64Array(T + 1)];
  for (const h of hs) facts(rules, h).forEach((f, j) => { const t = what === 'ready' ? f.ready : h.result.winner === (h.seat + j) % 4 ? f.turn + 1 : null; if (t != null) c[j ? 1 : 0][Math.min(T, Math.max(1, t))]++; });
  return c.map((x, j) => { let s = 0; return Array.from(x, v => (s += v) / hs.length / (j ? 3 : 1) * 100); });
}

/** Results split by something known about the seat: `of` gives a group number. */
export function groups(rules, hs, names, of) {
  const g = names.map(name => ({ name, me: [], ai: [] }));
  for (const h of hs) facts(rules, h).forEach((f, j) => { const s = (h.seat + j) % 4; g[of(f)][j ? 'ai' : 'me'].push([h.result.winner === s, h.result.scores[s], lose(h.result, s)]); });
  const sum = (x, all) => ({ n: x.length, share: x.length / all, win: wilson(x.filter(y => y[0]).length, x.length), lose: wilson(x.filter(y => y[2]).length, x.length), score: describe(x.map(y => y[1])) });
  return g.map(x => ({ name: x.name, me: sum(x.me, hs.length), ai: sum(x.ai, hs.length * 3) }));
}

/** How often something happened, l: [{of, won}]. The range takes those with the same `of` together, and is never narrower than for independent ones. */
function rate(l) {
  const n = l.length, k = l.reduce((a, x) => a + x.won, 0), r = k / n, by = new Map(); for (const x of l) by.set(x.of, (by.get(x.of) ?? 0) + x.won - r);
  const g = by.size, v = n * r * (1 - r), wide = v && g > 1 ? Math.max(1, [...by.values()].reduce((a, x) => a + x * x, 0) * g / (g - 1) / v) : 1, c = wilson(k / wide, n / wide);
  return { n, k, r: n ? r : null, lo: c.lo, hi: c.hi };
}

/**
 * Open melds at the end of a hand: how often there is one, how many on average, and every number from 0 to 4 with what came of it.
 * of: as for byWaits. each: chows, pungs and kongs per hand.
 */
export function byCalls(rules, hs, of = h => h) {
  const all = [[], []];
  for (const h of hs) facts(rules, h).forEach((f, j) => { const s = (h.seat + j) % 4; all[j ? 1 : 0].push({ of: of(h), open: f.open, sets: f.sets, won: +(h.result.winner === s), lost: +lose(h.result, s), score: h.result.scores[s] }); });
  const is = (l, f) => rate(l.map(x => ({ of: x.of, won: +f(x) }))), mean = (l, f) => l.length ? l.reduce((a, x) => a + f(x), 0) / l.length : null;
  const side = l => { const m = gap(l.map(x => [x.of, x.open, 1])); return { n: l.length, open: is(l, x => x.open > 0), mean: m.me, lo: m.lo == null ? null : Math.max(0, m.lo), hi: m.hi ?? null, called: mean(l.filter(x => x.open > 0), x => x.open), each: [0, 1, 2].map(i => mean(l, x => x.sets[i])),
    list: [0, 1, 2, 3, 4].map(k => { const q = l.filter(x => x.open === k); return { share: is(l, x => x.open === k), win: is(q, x => x.won), lose: is(q, x => x.lost), score: mean(q, x => x.score) }; }) }; };
  return { me: side(all[0]), ai: side(all[1]) };
}

export const BY_WAITS = ['1〜2枚', '3枚', '4枚', '5〜6枚', '7枚以上'], BY_WALLS = ['0.9枚以下', '1.0〜1.9枚', '2.0〜2.9枚', '3.0〜3.9枚', '4.0枚以上'], BY_TURN = ['〜6巡', '7〜9巡', '10〜12巡', '13巡〜'];
export const waitAt = n => n < 3 ? 0 : n < 5 ? n - 2 : n < 7 ? 3 : 4, wallAt = e => Math.min(4, Math.floor(e)), turnAt = t => t < 7 ? 0 : t < 10 ? 1 : t < 13 ? 2 : 3;
/**
 * Waits and wins: every seat counts once a hand, when it is ready to win with 8 fan for the first time, so a long hand does not count more often.
 * of: what belongs together for the ranges (the hand, or the person when there are many). A range is never narrower than for independent hands.
 * hope: the wins that WAITS gives hands with as many copies at the same turn.
 */
export function byWaits(rules, hs, of = h => h) {
  const all = [[], []];
  for (const h of hs) facts(rules, h).forEach((f, j) => { if (f.wait) all[j ? 1 : 0].push({ of: of(h), w: f.wait, won: +(h.result.winner === (h.seat + j) % 4) }); });
  const mean = (l, i) => { const x = l.filter(o => o.w[i] != null); return x.length ? x.reduce((a, o) => a + o.w[i], 0) / x.length : null; }, chance = o => { const [n, k] = WAITS.by[waitAt(o.w[1])][turnAt(o.w[0])]; return k / n; };
  const side = (l, seats) => ({ ...rate(l), share: l.length / seats, turn: mean(l, 0), copies: mean(l, 1), walls: mean(l, 2), real: mean(l, 3), hope: l.reduce((a, o) => a + chance(o), 0), dev: Math.sqrt(l.reduce((a, o) => a + chance(o) * (1 - chance(o)), 0)) });
  const split = (names, at, ref) => names.map((name, i) => ({ name, me: rate(all[0].filter(o => at(o.w) === i)), ai: rate(all[1].filter(o => at(o.w) === i)), ref: ref[i][1] / ref[i][0] })), known = all.flat().every(o => o.w[2] != null);
  return { me: side(all[0], hs.length), ai: side(all[1], hs.length * 3), copies: split(BY_WAITS, w => waitAt(w[1]), WAITS.by.map(r => r.reduce((a, x) => [a[0] + x[0], a[1] + x[1]], [0, 0]))), walls: known ? split(BY_WALLS, w => wallAt(w[2]), WAITS.walled) : null };
}

/** Are you getting better? Equal stretches of hands, and the difference between the later and the earlier half. */
export function growth(hs) {
  const an = hs.filter(h => h.an), use = an.length >= 40 && an.length >= hs.length * 0.6 ? an : hs, luck = use === an;
  const y = use.map(h => h.result.scores[h.seat]), s = luck ? use.map(h => h.an.shadow.result.scores[h.seat]) : null, n = y.length;
  if (n < 40) return { n };
  let v = y;
  if (luck) { const m = x => x.reduce((a, b) => a + b, 0) / n, my = m(y), ms = m(s); let ss = 0, sy = 0; s.forEach((x, i) => { ss += (x - ms) ** 2; sy += (x - ms) * (y[i] - my); }); v = y.map((x, i) => x - (ss ? sy / ss : 0) * s[i]); }
  const k = Math.min(5, Math.floor(n / 20)), parts = Array.from({ length: k }, (_, i) => { const a = Math.round(i * n / k), b = Math.round((i + 1) * n / k); return { a: a + 1, b, ...describe(v.slice(a, b)) }; });
  const h = n >> 1, A1 = describe(v.slice(0, h)), B1 = describe(v.slice(h)), va = A1.sd ** 2 / A1.n, vb = B1.sd ** 2 / B1.n, se = Math.sqrt(va + vb), d = B1.mean - A1.mean;
  const v1 = se ? se ** 4 / (va ** 2 / (A1.n - 1) + vb ** 2 / (B1.n - 1)) : 1, w = tOf(v1) * se;
  return { luck, parts, se, lo: d - w, hi: d + w, ...judge([{ n, diff: d, p: se ? tP(d / se, v1) : 1 }], n)[0] };
}

/** Luck you can put a number on, from reviewed hands. */
export function luck(hs) {
  const an = hs.filter(h => h.an);
  if (an.length < 10) return null;
  const deal = describe(an.map(h => h.an.shadow.result.scores[h.seat])), t = deal.sd ? deal.mean / (deal.sd / Math.sqrt(deal.n)) : 0, half = deal.sd ? tP(t, deal.n - 1) / 2 : 0.5;
  const tally = () => ({ n: 0, e: 0, v: 0, k: 0 }), add = (o, e, v, k) => { o.n++; o.e += e; o.v += v; o.k += +k; }, win = tally(), hit = tally();
  for (const h of an) {
    // From your 6th own turn: the first discard you made.  Reviews from before version 3 only have the chance for the turn as a whole.
    const mid = h.an.d.filter(x => x.o || x.w).slice(5).find(x => x.o || (x.a >= A.PLAY && x.a < A.CHI)), chance = mid && (mid.o ? mid.o[0] : winOf(mid, mid.a - A.PLAY));
    if (mid) add(win, chance, chance * (1 - chance), h.result.winner === h.seat);
    if (h.an.v >= 2) { let e = 0, v = 0; for (const x of h.an.d) if (x.r && x.a >= A.PLAY && x.a < A.CHI) { const p = riskOf(x, x.a - A.PLAY); e += p; v += p * (1 - p); } add(hit, e, v, lose(h.result, h.seat)); }
  }
  const z = o => ({ ...o, z: o.v ? (o.k - o.e) / Math.sqrt(o.v) : 0 });
  return { deal, top: t > 0 ? half : 1 - half, win: z(win), hit: z(hit) };
}

/** Where you and kdens part: by turn, on calls, on wins, and the single widest gaps. */
export function choices(hs) {
  const rows = [], drift = [], calls = [];
  const phase = [['1〜5巡目', 0], ['6〜10巡目', 0], ['11巡目〜', 0]].map(([name]) => ({ name, n: 0, same: 0, far: 0, by: [] }));
  const call = { n: 0, me: 0, ai: 0, less: 0, more: 0 }, win = { n: 0, missed: 0 }, gaps = [], kind = a => { const k = decode(a).k; return k === 'chi' || k === 'peng' || k === 'gang' ? 'call' : k; };
  for (const h of hs) {
    let turn = 0, sm = 0, ex = 0, all = 0; const ph = [[0, 0], [0, 0], [0, 0]], cl = [0, 0];
    if (h.an) for (const x of h.an.d) {
      const best = x.t[0][0], k = kind(best), m = kind(x.a), same = x.a === best;
      if (k === 'hu') { win.n++; if (m !== 'hu') win.missed++; }
      if (x.w || x.o || (k !== 'pass' && k !== 'call' && m !== 'pass' && m !== 'call' && !x.t.some(([a]) => a === 0))) {
        const gi = turn < 5 ? 0 : turn < 10 ? 1 : 2, g = phase[gi]; turn++; ph[gi][0] += same; ph[gi][1]++;
        g.n++; if (same) g.same++; if (x.p < x.t[0][1] * 0.1) g.far++;
      } else if (k !== 'hu' && m !== 'hu') {
        const a = m === 'call', b = k === 'call';
        call.n++; if (a) call.me++; if (b) call.ai++; if (b && !a) { call.less++; cl[0]--; } if (a && !b) { call.more++; cl[0]++; } cl[1]++;
      }
      sm += same; ex += x.t[0][1]; all++;
      if (!same) gaps.push({ h, x, w: x.t[0][1] - x.p });
    }
    if (all) { rows.push([sm, all]); drift.push((sm - ex) / all); phase.forEach((g, i) => g.by.push(ph[i])); if (cl[1]) calls.push(cl); }
  }
  // Decisions of one hand go together, so every range here counts hands, not decisions.
  const span = l => { const o = gap(l.map((x, i) => [i, ...x])); return { r: o.me, lo: o.se ? Math.max(0, o.lo) : null, hi: o.se ? Math.min(1, o.hi) : null }; };
  for (const g of phase) Object.assign(g, span(g.by.filter(x => x[1])));
  const c = gap(calls.map((x, i) => [i, ...x])); call.p = call.less + call.more >= 6 && c.se ? c.pv : null; judge([call], rows.length);
  // Agreement against what the difficulty predicts, earlier against later half.
  let trend = null; if (drift.length >= 40) { const h = drift.length >> 1, g = gap(drift.map((v, i) => i < h ? [i, 0, 0, v, 1] : [i, v, 1, 0, 0])); trend = judge([{ ...g, p: g.pv }], drift.length)[0]; }
  return { phase, call, win, all: span(rows), trend, gaps: gaps.sort((a, b) => b.w - a.w).slice(0, 5) };
}

/** Does your own wind matter? Seats reshuffled among your hands. */
export function seats(hs) {
  const y = hs.map(h => h.result.scores[h.seat]), g = hs.map(h => h.seat), m = y.reduce((a, b) => a + b, 0) / y.length, c = [0, 0, 0, 0]; for (const i of g) c[i]++;
  if (Math.min(...c) < 5) return null;
  const f = () => { const t = [0, 0, 0, 0]; for (let i = 0; i < y.length; i++) t[g[i]] += y[i] - m; return t.reduce((a, v, i) => a + v * v / c[i], 0); }, real = f(); let hit = 0, s = 99, u = 0;
  for (; u < 1000 || !hit && u < 20000; u++) { for (let i = g.length - 1; i > 0; i--) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; const j = (s >>> 0) % (i + 1), t = g[i]; g[i] = g[j]; g[j] = t; } if (f() >= real - 1e-9) hit++; }
  return judge([{ p: (1 + hit) / (1 + u) }], hs.length)[0];
}
