// The finer comparisons of the statistics page: you against the three kdens at your table.
import { describe, wilson, facts, tP, binomP } from './stats.js?v=6175bdca';
import { riskOf, winOf } from './analysis.js?v=6175bdca';
import { decode, A } from './engine.js?v=6175bdca';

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
  ['聴牌から和了まで届いた率', 'r', 1, 1, (r, s, f) => f.ready != null ? [r.winner === s, 1] : [0, 0]],
  ['聴牌前の放銃率', 'r', -1, 1, (r, s, f) => f.ready == null ? [lose(r, s), 1] : [0, 0]],
  ['聴牌後の放銃率', 'r', -1, 1, (r, s, f) => f.ready != null ? [lose(r, s), 1] : [0, 0]],
  ['和了の巡目', 'm', 0, 1, (r, s, f) => r.winner === s ? [f.turn + 1, 1] : [0, 0]],
  ['鳴いた局', 'r', 0, 1, (r, s, f) => [f.open > 0, 1]],
  ['1局の鳴き回数', 'm', 0, 2, (r, s, f) => [f.open, 1]],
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
  const gap = (k, a, b) => b && tot[k][1] - b ? a / b - (tot[k][0] - a) / (tot[k][1] - b) : null;
  const mine = METRICS.map((_, k) => { let a = 0, b = 0; for (let i = 0; i < n; i++) { a += num[k][i * 4]; b += den[k][i * 4]; } return [a, b]; });
  const real = mine.map(([a, b], k) => gap(k, a, b)), hit = new Array(K).fill(0);
  let s = 20260601; const pick = new Uint8Array(n);
  for (let r = 0; r < runs; r++) {
    for (let i = 0; i < n; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; pick[i] = s >>> 9 & 3; }
    for (let k = 0; k < K; k++) {
      let a = 0, b = 0; const x = num[k], y = den[k];
      for (let i = 0; i < n; i++) { const q = i * 4 + pick[i]; a += x[q]; b += y[q]; }
      const g = gap(k, a, b);
      if (g == null || Math.abs(g) >= Math.abs(real[k]) - 1e-9) hit[k]++;
    }
  }
  const out = METRICS.map(([name, kind, good, d], k) => {
    const [a, b] = mine[k], c = tot[k][0] - a, e = tot[k][1] - b, enough = n >= 20 && b >= 10 && e >= 10;
    return { name, kind, good, d, me: b ? a / b : null, ai: e ? c / e : null, meN: b, aiN: e, ci: kind === 'r' ? [wilson(a, b), wilson(c, e)] : null, p: enough && real[k] != null ? (1 + hit[k]) / (1 + runs) : null };
  });
  // Holm: with this many comparisons some look special by chance. The deal is luck, so it is not one of the findings.
  const test = out.filter(x => x.p != null && x.name !== '配牌の向聴数').sort((x, y) => x.p - y.p);
  let top = 0;
  test.forEach((x, i) => { top = Math.max(top, Math.min(1, x.p * (test.length - i))); x.sure = top < 0.05; x.hint = !x.sure && x.p < 0.05; });
  return out;
}

/** Where points come from, per hand. The rows add up to the average score, for you and for kdens. */
export const FLOW = ['ツモ和了', 'ロン和了', '放銃', 'ほかの人のツモ', 'ほかの人どうしのロン'];
export function flow(hs) {
  const kind = (r, s) => r.type === 'draw' ? -1 : r.winner === s ? +ron(r) : !ron(r) ? 3 : r.from === s ? 2 : 4, n = hs.length;
  return FLOW.map((name, k) => {
    let me = 0, ai = 0, a = 0, b = 0;
    const d = hs.map(h => { let x = 0; for (let j = 0; j < 4; j++) { const s = (h.seat + j) % 4; if (kind(h.result, s) !== k) continue; const v = h.result.scores[s]; if (j) { ai += v; b++; x -= v / 3; } else { me += v; a++; x += v; } } return x; });
    return { name, me: me / n, ai: ai / n / 3, meRate: a / n, aiRate: b / n / 3, diff: describe(d) };
  });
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

/** Are you getting better? Equal stretches of hands, and the difference between the later and the earlier half. */
export function growth(hs) {
  const an = hs.filter(h => h.an), use = an.length >= 40 && an.length >= hs.length * 0.6 ? an : hs, luck = use === an;
  const y = use.map(h => h.result.scores[h.seat]), s = luck ? use.map(h => h.an.shadow.result.scores[h.seat]) : null, n = y.length;
  if (n < 40) return { n };
  let v = y;
  if (luck) { const m = x => x.reduce((a, b) => a + b, 0) / n, my = m(y), ms = m(s); let ss = 0, sy = 0; s.forEach((x, i) => { ss += (x - ms) ** 2; sy += (x - ms) * (y[i] - my); }); v = y.map((x, i) => x - (ss ? sy / ss : 0) * s[i]); }
  const k = Math.min(5, Math.floor(n / 20)), parts = Array.from({ length: k }, (_, i) => { const a = Math.round(i * n / k), b = Math.round((i + 1) * n / k); return { a: a + 1, b, ...describe(v.slice(a, b)) }; });
  const h = n >> 1, A1 = describe(v.slice(0, h)), B1 = describe(v.slice(h)), va = A1.sd ** 2 / A1.n, vb = B1.sd ** 2 / B1.n, se = Math.sqrt(va + vb), d = B1.mean - A1.mean;
  return { n, luck, parts, diff: d, se, p: se ? tP(d / se, se ** 4 / (va ** 2 / (A1.n - 1) + vb ** 2 / (B1.n - 1))) : 1 };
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
  const phase = [['1〜5巡目', 0], ['6〜10巡目', 0], ['11巡目〜', 0]].map(([name]) => ({ name, n: 0, same: 0, far: 0 }));
  const call = { n: 0, me: 0, ai: 0, less: 0, more: 0 }, win = { n: 0, missed: 0 }, gaps = [], kind = a => { const k = decode(a).k; return k === 'chi' || k === 'peng' || k === 'gang' ? 'call' : k; };
  for (const h of hs) {
    let turn = 0;
    if (h.an) for (const x of h.an.d) {
      const best = x.t[0][0], k = kind(best), m = kind(x.a), same = x.a === best;
      if (k === 'hu') { win.n++; if (m !== 'hu') win.missed++; }
      if (x.w || x.o || (k !== 'pass' && k !== 'call' && m !== 'pass' && m !== 'call' && !x.t.some(([a]) => a === 0))) {
        const g = phase[turn < 5 ? 0 : turn < 10 ? 1 : 2]; turn++;
        g.n++; if (same) g.same++; if (x.p < x.t[0][1] * 0.1) g.far++;
      } else if (k !== 'hu' && m !== 'hu') {
        const a = m === 'call', b = k === 'call';
        call.n++; if (a) call.me++; if (b) call.ai++; if (b && !a) call.less++; if (a && !b) call.more++;
      }
      if (!same) gaps.push({ h, x, w: x.t[0][1] - x.p });
    }
  }
  call.p = binomP(call.less, call.less + call.more, 0.5);
  return { phase, call, win, gaps: gaps.sort((a, b) => b.w - a.w).slice(0, 5) };
}
