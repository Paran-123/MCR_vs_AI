// What can be said about everybody who plays on the public site (shown by owner.html, after signing in).
// Hands of one person resemble each other, so wherever there are enough people the error is counted in people, not in hands.
import { Hand, unpackWalls } from './engine.js?v=869e23b0';
import { nameOf } from './collect.js?v=869e23b0';
import { LEN, LENS, describe, wilson, compute, matches, facts, fisherP, tP, tOf, judge, steady, wide, need, belief, normalP, gap, KEEP } from './stats.js?v=869e23b0';
import { FAN_JP, FAN_PT } from './tiles.js?v=869e23b0';
import { METRICS, FLOW, pace, byWaits, byCalls } from './deep.js?v=869e23b0';
import { TILT } from './analysis.js?v=869e23b0';
import { situations, spots, habits, cost, ready, SPOTS, sound, kindOf, KINDS } from './situ.js?v=869e23b0';

const pause = () => new Promise(r => setTimeout(r));
/** Runs f over a list in slices, so that a page stays alive; tell(share done). */
async function each(list, f, tell) { let t = performance.now(); for (let i = 0; i < list.length; i++) { f(list[i]); if (performance.now() - t > 60) { tell?.(i / list.length); await pause(); t = performance.now(); } } }
const played = new WeakMap();   // a row that was checked once is not replayed when the page refreshes
/** Only games that replay by the rules count; devices that share a hand (a restored or copied record) are one player. */
export async function clean(rules, rows, tell) {
  const up = new Map(), root = p => { while (up.get(p) !== p) p = up.get(p); return p; }, first = new Map(), hs = [];
  let bad = 0;
  await each(rows, ({ player, data: r }) => {
    if (!up.has(player)) up.set(player, player);
    try {
      let x = played.get(r);
      if (x === null) throw 0;
      if (!x) {
        played.set(r, null);
        const w = unpackWalls(r.walls), h = new Hand(rules, { quan: r.quan, walls: w });
        if (!LENS.includes(r.len) || !Number.isInteger(r.no) || r.no < 0 || r.no > 15 || !/^[\w-]{3,60}$/.test(r.match) || typeof r.id !== 'string' || typeof r.match !== 'string' || !Array.isArray(r.moves) || !r.moves.every(Number.isInteger) || ![0, 1, 2, 3].includes(r.seat) || ![0, 1, 2, 3].includes(r.quan) || !Number.isFinite(r.at) || !/^[\w-]{3,60}$/.test(r.id) || w.flat().sort((a, b) => a - b).some((t, i) => t !== i >> 2)) throw 0;
        for (let i = 0; h.phase !== 'end';) { const c = {}; for (const p of h.deciders()) c[p] = r.moves[i++]; h.step(c); }
        // only what was checked goes on: anybody can send to the store
        played.set(r, x = { id: r.id, match: r.match, no: r.no, len: r.len, at: r.at, quan: r.quan, seat: r.seat, walls: r.walls, moves: h.moves, result: h.result, an: sound(r.an) });
      }
      const old = first.get(r.id);
      if (old) { up.set(root(player), root(old.player)); if ((x.an?.v ?? -1) > (old.an?.v ?? -1)) old.an = x.an; return; }
      x.player = x.from = player; first.set(r.id, x); hs.push(x);
    } catch { bad++; }
  }, tell);
  for (const h of hs) h.player = root(h.player);
  return { hs: hs.sort((a, b) => a.at - b.at), bad };
}
export { tOf, judge, steady, wide, need, gap, KEEP };
const mean = x => x.reduce((a, b) => a + b, 0) / x.length;
/** Scores with the luck of the tiles taken out where a review is there: kdens' score on the same walls averages 0. */
export function lucky(hs) {
  const an = hs.filter(h => h.an), y = an.map(h => h.result.scores[h.seat]), s = an.map(h => h.an.s ?? h.an.shadow.result.scores[h.seat]);
  if (an.length < 30) return { b: 0, score: h => h.result.scores[h.seat] };
  const my = mean(y), ms = mean(s), b = s.reduce((t, v, i) => t + (v - ms) * (y[i] - my), 0) / (s.reduce((t, v) => t + (v - ms) ** 2, 0) || 1);
  return { b, score: h => h.result.scores[h.seat] - (h.an ? b * (h.an.s ?? h.an.shadow.result.scores[h.seat]) : 0) };
}
/** How much players really differ, and each player's edge drawn towards the average by how little is known. The spread itself is
 *  uncertain, so the answers are averaged over every spread, weighted by how well it fits (beforehand nearly flat, half-Cauchy of scale 10: a tighter
 *  guess made the ranges too narrow where players really differ a lot). */
export function skill(groups) {
  const g = groups.filter(x => x.y.length >= 5), N = g.reduce((t, x) => t + x.y.length, 0), k = g.length;
  if (k < 2 || N - k < 20) return null;
  const m = g.map(x => mean(x.y)), s2 = g.reduce((t, x, i) => t + x.y.reduce((a, v) => a + (v - m[i]) ** 2, 0), 0) / (N - k), e = g.map(x => s2 / x.y.length), grid = [];
  for (let tau = 0.125; tau < 20; tau += 0.25) {
    const w = e.map(v => 1 / (tau * tau + v)), W = w.reduce((a, b) => a + b), mu = w.reduce((t, v, i) => t + v * m[i], 0) / W;
    grid.push({ tau, W, mu, l: -Math.log(W) / 2 + w.reduce((t, v, i) => t + Math.log(v) / 2 - v * (m[i] - mu) ** 2 / 2, 0) - Math.log(1 + tau * tau / 100) });
  }
  const top = Math.max(...grid.map(q => q.l)), all = grid.reduce((t, q) => t + (q.p = Math.exp(q.l - top)), 0), avg = f => grid.reduce((t, q) => t + q.p / all * f(q), 0);
  const both = (c, v) => { const a = avg(c); return [a, Math.sqrt(avg(q => v(q) + (c(q) - a) ** 2))]; }, cut = p => { let t = 0; for (const q of grid) if ((t += q.p / all) >= p) return q.tau; return 20; }, [mu, se] = both(q => q.mu, q => 1 / q.W);
  const list = g.map((x, i) => { const f = q => q.tau ** 2 / (q.tau ** 2 + e[i]), [est, sd] = both(q => q.mu + f(q) * (m[i] - q.mu), q => f(q) * e[i] + (1 - f(q)) ** 2 / q.W); return { id: x.id, n: x.y.length, raw: m[i], est, sd }; });
  const fit = { m, e, grid: grid.map(q => ({ ...q, p: q.p / all })), ids: g.map(x => x.id) };
  return { fit, k, mu, se, tau: avg(q => q.tau), lo: cut(0.025), hi: cut(0.975), sd: Math.sqrt(s2), list: list.sort((a, b) => b.est - a.est) };
}
const PHI = z => z > 0 ? 1 - normalP(z) / 2 : normalP(z) / 2;
/** Who of two is stronger, from the same picture of everybody: chance that i is, the difference and its 95% range. */
export function duel(sk, i, j) {
  const { m, e, grid } = sk.fit, q = grid.filter(x => x.p > 1e-7).map(x => { const t = x.tau ** 2, a = t / (t + e[i]), b = t / (t + e[j]); return { p: x.p, d: a * (m[i] - x.mu) - b * (m[j] - x.mu), s: Math.sqrt(a * e[i] + b * e[j] + (a - b) ** 2 / x.W) }; });
  const up = y => q.reduce((t, x) => t + x.p * PHI((x.d - y) / x.s), 0), at = v => { let lo = -80, hi = 80; for (let k = 0; k < 50; k++) { const y = (lo + hi) / 2; up(y) > v ? lo = y : hi = y; } return lo; };
  return { chance: up(0), diff: q.reduce((t, x) => t + x.p * x.d, 0), lo: at(0.975), hi: at(0.025) };
}
/** The same chance alone, for the first 60 of the order against each other: [i][j] = chance that i is stronger. */
export function chances(sk) {
  const { m, e, grid, ids } = sk.fit, G = grid.filter(x => x.p > 1e-7), ix = sk.list.slice(0, 60).map(x => ids.indexOf(x.id)), one = (i, j) => { let t = 0; for (const x of G) { const q = x.tau ** 2, a = q / (q + e[i]), b = q / (q + e[j]), d = a * (m[i] - x.mu) - b * (m[j] - x.mu), s = Math.sqrt(a * e[i] + b * e[j] + (a - b) ** 2 / x.W); t += x.p * PHI(d / s); } return t; }, C = ix.map(() => new Array(ix.length).fill(0.5));
  for (let i = 0; i < ix.length; i++) for (let j = i + 1; j < ix.length; j++) C[j][i] = 1 - (C[i][j] = one(ix[i], ix[j])); return C;
}
/** How sure the order is: many possible worlds are drawn that fit the results, and everybody's place is read off in each. */
export function ranks(sk, runs = 4000) {
  const { m, e, grid, ids } = sk.fit, k = m.length, n = k > 150 ? 1000 : runs, c = m.map(() => new Uint32Array(k)), th = new Float64Array(k), o = Array.from({ length: k }, (_, i) => i), sum = []; let s = 424243, t = 0; for (const x of grid) sum.push(t += x.p);
  const u = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) + 0.5) / 2 ** 32; }, z = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
  for (let r = 0; r < n; r++) { const v = u() * t; let g = 0; while (sum[g] < v && g < grid.length - 1) g++; const q = grid[g], t2 = q.tau ** 2, mu = q.mu + z() / Math.sqrt(q.W); for (let i = 0; i < k; i++) { const f = t2 / (t2 + e[i]); th[i] = mu + f * (m[i] - mu) + Math.sqrt(f * e[i]) * z(); } o.sort((a, b) => th[b] - th[a]); o.forEach((i, p) => { c[i][p]++; }); }
  return new Map(ids.map((id, i) => { let a = 0, lo = null, hi = null, avg = 0; for (let p = 0; p < k; p++) { a += c[i][p]; avg += c[i][p] * (p + 1); if (lo == null && a > n * 0.025) lo = p + 1; if (hi == null && a >= n * 0.975) hi = p + 1; } return [id, { lo, hi, avg: avg / n, first: c[i][0] / n }]; }));
}
const day = t => new Date(+new Date(t) + 9 * 36e5).toISOString().slice(0, 10);

/** Players by number of hands, with a short name each. */
const grouped = new WeakMap();   // the same list is asked for again and again
export function people(hs) { if (!grouped.has(hs)) grouped.set(hs, group(hs)); return grouped.get(hs).slice(); }
function group(hs) {
  const P = new Map(); for (const h of hs) { if (!P.has(h.player)) P.set(h.player, []); P.get(h.player).push(h); }
  return [...P].map(([id, l]) => ({ id, l, days: new Set(l.map(h => day(h.at))) })).sort((a, b) => b.l.length - a.l.length || (a.id < b.id ? -1 : 1)).map((p, i) => ({ ...p, name: 'P' + (i + 1) }));
}
/** People as the unit of error, once there are enough of them and no few play nearly everything; before that hands, and then only about these people. */
export function unit(hs) {
  const n = new Map(); for (const h of hs) n.set(h.player, (n.get(h.player) || 0) + 1);
  const eff = hs.length ** 2 / ([...n.values()].reduce((t, x) => t + x * x, 0) || 1), many = n.size >= 10 && eff >= 5;
  return { many, eff, k: n.size, of: many ? h => h.player : h => h };
}
/** How strong: the average player against kdens, how far players differ, and everybody's own estimate. */
export function strength(hs) {
  const P = people(hs), U = unit(hs), L = lucky(hs), sk = P.length > 1 ? skill(P.map(p => ({ id: p.id, y: p.l.map(L.score) }))) : null;
  const raw = gap(hs.map(h => [U.of(h), h.result.scores[h.seat], 1])), adj = gap(hs.map(h => [U.of(h), L.score(h), 1]));
  // one person: the average over their hands together with what is known beforehand, as in the app; a few: just their average
  let head = null;
  if (U.many && sk && sk.k >= 10) head = { kind: 'people', mean: sk.mu, lo: sk.mu - 1.96 * sk.se, hi: sk.mu + 1.96 * sk.se, se: sk.se };
  else if (adj.se && hs.length >= 20) head = P.length === 1 ? { kind: 'one', ...belief(adj.diff, adj.se, hs.length - 2), se: adj.se, look: steady(adj.pv, hs.length) } : { kind: 'these', mean: adj.diff, lo: adj.lo, hi: adj.hi, se: adj.se, look: steady(adj.pv, hs.length) };
  const f = FLOW.map((name, i) => ({ name, ...gap(hs.map(h => { const x = part(h, h.seat), y = [1, 2, 3].map(j => part(h, (h.seat + j) % 4)); return [U.of(h), x[i], 1, y.reduce((t, q) => t + q[i], 0), 3]; })) }));
  for (const x of f) if (hs.length >= 30 && x.se) x.p = x.pv;
  if (head?.kind === 'people') head.look = steady(normalP(head.mean / head.se), hs.length);
  return { U, sk, raw, adj, head, b: L.b, reviewed: hs.filter(h => h.an).length, n: hs.length, flow: judge(f, hs.length), cuts: cuts(hs, L.score), learn: learn(P, L.score, hs.length), path: path(hs, U, L.score), spread: spread(hs) };
}
/** The estimate as it moved while hands came in, with the range that holds at every moment at once. */
function path(hs, U, score) {
  const n = hs.length, out = []; if (n < 20) return out;
  const at = new Set(Array.from({ length: 40 }, (_, i) => Math.round(20 * (n / 20) ** (i / 39)))), by = new Map(); let T = 0, c = 0;
  for (const h of hs) { const k = U.of(h), g = by.get(k) ?? [0, 0]; g[0] += score(h); g[1]++; by.set(k, g); T += score(h); c++; if (!at.has(c) || by.size < 2) continue;
    const e = [...by.values()].filter(g => c > g[1]).map(g => (T - g[0]) / (c - g[1])), m = mean(e), se = Math.sqrt((e.length - 1) / e.length * e.reduce((t, x) => t + (x - m) ** 2, 0)); const big = [...by.values()].reduce((t, g) => t + g[1] ** 2, 0), w = wide(c) * tOf(Math.max(1, c * c / big - 1)) / 1.96; out.push({ n: c, est: T / c, lo: T / c - w * se, hi: T / c + w * se }); }
  return out;
}
/** Points of a hand in classes, for players and for the three kdens. */
export const CLASSES = [['−41点以下', x => x <= -41], ['−40〜−25点', x => x <= -25], ['−24〜−9点', x => x <= -9], ['−8点', x => x < 0], ['0点(流局)', x => x === 0], ['+32〜+39点', x => x <= 39], ['+40〜+55点', x => x <= 55], ['+56点以上', () => true]];
function spread(hs) { const c = CLASSES.map(([name]) => ({ name, me: 0, ai: 0 })), of = x => CLASSES.findIndex(q => q[1](x)); for (const h of hs) for (let j = 0; j < 4; j++) c[of(h.result.scores[(h.seat + j) % 4])][j ? 'ai' : 'me']++; return c; }
/** One seat's points of a hand, by where they came from (the order of FLOW). */
function part(h, s) { const r = h.result, x = [0, 0, 0, 0, 0], v = r.scores[s]; if (r.type === 'draw') return x; x[r.winner === s ? r.type === 'tsumo' ? 0 : 1 : r.type === 'tsumo' ? 3 : r.from === s ? 2 : 4] = v; return x; }

function inverse(A) {
  const n = A.length, M = A.map((r, i) => [...r, ...r.map((_, j) => +(i === j))]);
  for (let i = 0; i < n; i++) { let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; if (Math.abs(M[p][i]) < 1e-9) return null; [M[i], M[p]] = [M[p], M[i]]; const d = M[i][i]; for (let k = 0; k < 2 * n; k++) M[i][k] /= d; for (let j = 0; j < n; j++) if (j !== i) { const q = M[j][i]; for (let k = 0; k < 2 * n; k++) M[j][k] -= q * M[i][k]; } }
  return M.map(r => r.slice(n));
}
/** Do results differ between groups of hands when each person is compared with themselves only? p: groups reshuffled within every person. */
export function within(ys, who, g, names, runs = 1000) {
  const k = names.length, N = ys.length, P = new Map(); who.forEach((w, i) => { if (!P.has(w)) P.set(w, []); P.get(w).push(i); });
  const r = new Float64Array(N), n = new Array(k).fill(0), A = Array.from({ length: k }, () => new Array(k).fill(0)), b = new Array(k).fill(0), raw = names.map(() => 0);
  for (const l of P.values()) { const m = l.reduce((t, i) => t + ys[i], 0) / l.length, c = new Array(k).fill(0); for (const i of l) { r[i] = ys[i] - m; c[g[i]]++; } for (let a = 0; a < k; a++) { A[a][a] += c[a]; for (let q = 0; q < k; q++) A[a][q] -= c[a] * c[q] / l.length; } }
  for (let i = 0; i < N; i++) { n[g[i]]++; b[g[i]] += r[i]; raw[g[i]] += ys[i]; }
  const use = names.map((_, i) => i).filter(i => n[i] >= 10), rows = names.map((name, i) => ({ name, n: n[i], people: new Set(who.filter((_, j) => g[j] === i)).size, raw: n[i] ? raw[i] / n[i] : null }));
  if (use.length < 2 || N < 60) return { rows, p: null };
  const B = inverse(use.map(a => use.map(q => A[a][q] + n[a] * n[q] / N))), x = B && use.map((_, a) => use.reduce((t, q, j) => t + B[a][j] * b[q], 0));
  if (!B) return { rows, p: null };
  const df = N - P.size - use.length + 1, s2 = Math.max(0, r.reduce((t, v) => t + v * v, 0) - x.reduce((t, v, a) => t + v * b[use[a]], 0)) / df, t = tOf(df);
  use.forEach((q, a) => { let v = 0; for (let i = 0; i < use.length; i++) for (let j = 0; j < use.length; j++) v += B[a][i] * A[use[i]][use[j]] * B[j][a]; const e = t * Math.sqrt(Math.max(0, v * s2)); Object.assign(rows[q], { diff: x[a], lo: x[a] - e, hi: x[a] + e }); });
  const stat = l => { const z = new Float64Array(k); for (let i = 0; i < N; i++) z[l[i]] += r[i]; let t = 0; for (const a of use) t += z[a] * z[a] / n[a]; return t; }, real = stat(g), q = Int8Array.from(g), L = [...P.values()].filter(l => l.length > 1);
  let hit = 0, s = 20270101, u = 0; const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 2 ** 32; };
  for (; u < runs || !hit && u < 20 * runs; u++) { for (const l of L) for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = q[l[i]]; q[l[i]] = q[l[j]]; q[l[j]] = t; } if (stat(q) >= real * (1 - 1e-12)) hit++; }
  return { rows, p: (1 + hit) / (1 + u) };
}
const jst = h => new Date(h.at + 9 * 36e5);
export const CUTS = [['席', ['東', '南', '西', '北'], h => h.seat], ['対局の長さ', LENS.map(n => LEN[n]), h => LENS.indexOf(h.len)], ['時間帯', ['0〜5時', '6〜11時', '12〜17時', '18〜23時'], h => jst(h).getUTCHours() / 6 | 0], ['曜日', [...'月火水木金土日'], h => (jst(h).getUTCDay() + 6) % 7]];
function cuts(hs, score) { const y = hs.map(score), w = hs.map(h => h.player), runs = Math.max(400, Math.min(1000, Math.round(2e6 / (hs.length || 1)))); return judge(CUTS.map(([name, names, of]) => ({ name, ...within(y, w, hs.map(of), names, runs) })), hs.length); }

/** What changes as people play more: the slope on doublings of their own hand count, each person against themselves. */
function slope(groups) {
  const g = groups.filter(l => l.length >= 15); if (g.length < 8) return null;
  const rows = g.map((l, c) => { const x = l.map((_, i) => Math.log2(i + 1)), mx = mean(x), my = mean(l); return [c, l.reduce((t, v, i) => t + (x[i] - mx) * (v - my), 0), x.reduce((t, v) => t + (v - mx) ** 2, 0)]; }), o = gap(rows);
  return o.se ? { ...o, k: g.length, p: o.pv } : null;
}
function learn(P, score, n) { const q = [{ name: '牌の運を除いた点数', unit: '点', ...slope(P.map(p => p.l.map(score))) }]; return judge(q, n); }
/** Which ways of playing go with good results across people. Both come from different hands of each person, so a lucky hand cannot tie them together. */
export function pairs(xs, runs = 2000) {   // xs: per person [trait in odd hands, score in even hands, trait in even hands, score in odd hands]
  const rank = v => { const o = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]), r = []; for (let i = 0; i < o.length;) { let j = i; while (j < o.length && o[j][0] === o[i][0]) j++; for (let q = i; q < j; q++) r[o[q][1]] = (i + j - 1) / 2; i = j; } const m = mean(r), d = Math.sqrt(r.reduce((t, x) => t + (x - m) ** 2, 0)) || 1; return r.map(x => (x - m) / d); };
  const c = [0, 1, 2, 3].map(i => rank(xs.map(x => x[i]))), n = xs.length, f = o => { let t = 0; for (let i = 0; i < n; i++) t += c[0][i] * c[1][o[i]] + c[2][i] * c[3][o[i]]; return t / 2; }, o = xs.map((_, i) => i), real = f(o);
  let hit = 0, s = 777, u = 0; for (; u < runs || !hit && u < 20 * runs; u++) { for (let i = n - 1; i > 0; i--) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; const j = (s >>> 0) % (i + 1), t = o[i]; o[i] = o[j]; o[j] = t; } if (Math.abs(f(o)) >= Math.abs(real) - 1e-12) hit++; }
  return { r: real, p: (1 + hit) / (1 + u) };
}
export const TRAITS = [['鳴く割合', (h, f) => f.open > 0], ['聴牌できた割合', (h, f) => f.ready != null], ['和了の番数', h => h.result.winner === h.seat ? h.result.fan : null], ['放銃の割合', h => h.result.type === 'ron' && h.result.from === h.seat], ['kdensとの一致率', (h, f, rules) => { const r = h.an && spots(rules, h); return r?.length ? r.filter(x => x.same).length / r.length : null; }]];
/** Everything one can measure in a hand of a person: of(h) = [amount, out of]. The last three need the review, or use it where it is there. */
export function measures(rules, score) {
  const own = METRICS.filter(m => m[0] !== '配牌の向聴数').map(([name, kind, good, d, f]) => ({ name, kind, good, d, of: h => { const [a, b] = f(h.result, h.seat, facts(rules, h)[0]); return [+a, b]; } })), rows = h => h.an && ready(h) ? spots(rules, h) : [];
  return [...own, { name: 'kdensとの一致率', kind: 'r', good: 0, d: 1, of: h => { const r = rows(h); return [r.filter(x => x.same).length, r.length]; } },
    { name: '判断による損得', kind: 'm', good: 1, d: 1, unit: '点', of: h => { const r = rows(h); return r.length ? [-r.reduce((t, x) => t + (x.same ? 0 : x.loss ?? 0), 0), 1] : [0, 0]; } },
    { name: '牌の運を除いた点数', kind: 'm', good: 1, d: 1, unit: '点', of: h => [score(h), 1] }];
}
/** One person's (or one group's) ways of playing beside another's. times: how many such pairs one could have picked. */
export function versus(rules, mine, rest, score = lucky([...mine, ...rest]).score, times = 1) {
  const U = unit(rest), all = [...mine, ...rest], out = measures(rules, score).map(({ of, ...x }) => {
    const o = gap(all.map((h, i) => { const [a, b] = of(h); return i < mine.length ? [h, a, b, 0, 0] : [U.many ? h.player : h, 0, 0, a, b]; }));
    const ok = mine.length >= 20 && rest.length >= 20 && o.n >= 20 && o.m >= 20 && o.se > 0 && (x.kind !== 'r' || [o.got, o.n - o.got, o.its, o.m - o.its].every(v => v >= 5));
    return { ...x, ...o, near: o.ai && !x.unit ? Math.abs(o.ai) * 0.1 : null, p: ok ? o.pv : null };
  });
  return judge(out, mine.length + Math.min(rest.length, mine.length), times);
}
/** Fans of two people's wins, as shares of their own wins. */
export function fansOf(A, B, times = 1) {
  const w = l => l.filter(h => h.result.winner === h.seat), a = w(A), b = w(B), ids = new Map(); [a, b].forEach((l, k) => { for (const h of l) for (const [id] of h.result.fans) { if (!ids.has(id)) ids.set(id, [0, 0]); ids.get(id)[k]++; } });
  return { a: a.length, b: b.length, list: judge([...ids].map(([id, [x, y]]) => ({ id, name: FAN_JP[id], pt: FAN_PT[id], a: x, b: y, me: a.length ? x / a.length : null, ai: b.length ? y / b.length : null, p: x + y >= 10 && a.length >= 10 && b.length >= 10 ? fisherP(x, a.length, y, b.length) : null })), A.length + B.length, times).sort((p, q) => q.me + q.ai - p.me - p.ai) };
}
/** Two people side by side. Strength comes from the picture of everybody; the rest from their own hands, with allowance for how many pairs one could pick. */
export function pair(rules, hs, sk, a, b) {
  const A = hs.filter(h => h.player === a), B = hs.filter(h => h.player === b), n = people(hs).filter(p => p.l.length >= 20).length, times = Math.max(1, n * (n - 1) / 2), i = sk ? sk.fit.ids.indexOf(a) : -1, j = sk ? sk.fit.ids.indexOf(b) : -1, { score } = lucky(hs);
  const rows = l => l.filter(h => h.an && ready(h)).map(h => [h, spots(rules, h)]), ra = rows(A), rb = rows(B), N = Math.min(ra.length, rb.length);
  const spot = SPOTS.map((x, g) => { let m = 0, q = 0; const c = [0, 0], o = gap([[ra, 0], [rb, 1]].flatMap(([l, k]) => l.map(([h, r]) => { let t = 0, n = 0; for (const y of r) if (y.groups.includes(g)) { t += y.same - y.top; n++; c[k] += y.same; } return k ? [h, 0, 0, t, n] : [h, t, n, 0, 0]; }))); return { ...x, ...o, sa: o.n ? c[0] / o.n : null, sb: o.m ? c[1] / o.m : null, p: N >= 20 && o.n >= 50 && o.m >= 50 && o.se ? o.pv : null }; });
  return { A, B, times, duel: i >= 0 && j >= 0 ? duel(sk, i, j) : null, parts: A.length && B.length ? parts(A, B, times) : null, choices: A.length && B.length ? choices(rules, A, B, times) : null, ways: A.length && B.length ? versus(rules, A, B, score, times) : [], fans: fansOf(A, B, times), spots: judge(spot, 2 * N, times), each: sk ? [1, 2, 3, 5].map(d => [d, 2 * ((1.96 + 0.8416) * sk.sd / d) ** 2]) : [] };
}
/** Few wins or deals into a win behind a number: the error itself is not known well, so the range gets wider. */
const wider = (o, n) => { const v = Math.max(1, n - 1), k = Math.max(1, tOf(v) / ((o.hi - o.diff) / o.se)) * (o.hi - o.diff); return { lo: o.diff - k, hi: o.diff + k, pv: Math.max(o.pv, tP(o.diff / o.se, v)) }; };
/** Per hand: the amounts that `parts` compares, and what they are made of. */
function shares(A, B) {
  const all = [...A, ...B], pt = h => h.result.scores[h.seat], won = h => h.result.winner === h.seat, fed = h => h.result.type === 'ron' && h.result.from === h.seat, side = (l, f) => { const x = l.filter(f); return { n: x.length, r: l.length ? x.length / l.length : 0, s: x.length ? mean(x.map(pt)) : null }; };
  const w = [side(A, won), side(B, won)], d = [side(A, fed), side(B, fed)], mid = q => q[0].s == null ? q[1].s ?? 0 : q[1].s == null ? q[0].s : (q[0].s + q[1].s) / 2, W = mid(w), D = mid(d);
  const y = [h => won(h) ? W : 0, h => won(h) ? pt(h) - W : 0, h => fed(h) ? D : 0, h => fed(h) ? pt(h) - D : 0, h => won(h) || fed(h) ? 0 : pt(h)], an = all.filter(h => h.an), sh = h => h.an ? h.an.s ?? h.an.shadow.result.scores[h.seat] : 0;
  let b = y.map(() => 0); if (an.length >= 30) { const s = an.map(sh), m = mean(s), v = s.reduce((t, x) => t + (x - m) ** 2, 0) || 1; b = y.map(f => { let t = 0; an.forEach((h, i) => { t += (s[i] - m) * f(h); }); return t / v; }); }
  const B0 = b.reduce((t, x) => t + x, 0), f = [h => B0 * sh(h), ...y.map((q, i) => h => q(h) - b[i] * sh(h))];
  // for the errors: how far one hand moves each part, where the average size moves along with it
  const pull = (q, hit) => { const r0 = (q[0].r + q[1].r) / 2, S = mid(q), cut = (q[0].s ?? S) - (q[1].s ?? S), dr = q[0].r - q[1].r, of = (h, i) => { const on = hit(h) ? 1 : 0, c = q[i].r ? on * (pt(h) - q[i].s) / q[i].r : 0, e = on - q[i].r; return [(i ? -1 : 1) * e * S + dr / 2 * c, (i ? -1 : 1) * c * r0 + cut / 2 * e]; }; return [dr * S, cut * r0].map((est, k) => (h, i) => i ? -est / 2 - of(h, 1)[k] : est / 2 + of(h, 0)[k]); };
  const g = [(h, i) => B0 * sh(h), ...[...pull(w, won), ...pull(d, fed), h => y[4](h)].map((q, k) => (h, i) => q(h, i) - b[k] * sh(h))];
  return { f, g, w, d, B0, pt, sh, reviewed: an.length };
}
/**
 * Where the difference in points between two sides comes from. The parts add up to it exactly: the luck of the tiles (what kdens' score on the same
 * walls foretells), how often and how big the wins and the deals into a win are, and what other people's wins cost. "How often" is the difference in
 * frequency at the average size of both sides, "how big" the rest, so neither side is the yardstick. Luck is taken out of each part by itself.
 */
export function parts(A, B, times = 1, by = h => h, own = h => h) {
  const { f, g, w, d, B0, pt, sh, reviewed } = shares(A, B), nA = A.length, enough = nA >= 20 && B.length >= 20;
  const row = (g, a = A) => gap([...a.map(h => [own(h), g(h, 0), 1, 0, 0]), ...B.map(h => [by(h), 0, 0, g(h, 1), 1])]), half = nA >> 1, rare = [0, w, w, d, d, 0];
  const names = ['牌の運', '和了の多さ', '和了の大きさ', '放銃の多さ', '放銃の大きさ', 'ほかの人の和了'];
  const list = f.map((y, i) => { const o = row(g[i]), q = rare[i], few = !enough || !o.se || q && Math.min(q[0].n, q[1].n) < 10; const e = few || !q ? o : { ...o, ...wider(o, Math.min(q[0].n, q[1].n)) }; return { name: names[i], ...o, ...(few ? { lo: null, hi: null } : { lo: e.lo, hi: e.hi }), p: few || !i ? null : e.pv, early: nA >= 40 ? row(y, A.slice(0, half)).diff : null, late: nA >= 40 ? row(y, A.slice(half)).diff : null }; });
  const n = nA + Math.min(nA, B.length); rate(list.slice(1), n, times); list[0].level = 'luck';
  return { raw: row(pt), fair: row(h => pt(h) - B0 * sh(h)), list, win: w, lose: d, reviewed, n: nA, m: B.length, halves: half };
}
/** Like judge, but made for somebody picked out of `times` people because of the result: 'はっきり' allows for everybody one could have picked, and
 *  'ありそう' has to hold after the correction for all rows. Without any real differences that is seen in about 1 of 20 lists, also for the best and the last of 12. */
export function rate(list, n, times = 1) { judge(list, n); for (const x of list) if (x.p != null) { x.firm = Math.min(1, x.firm * times); x.level = x.firm < 0.05 ? 'sure' : x.adj < 0.05 ? 'hint' : x.level === 'same' ? 'same' : 'open'; } return list; }
/** The same difference seen from the choices: expected points a hand lost by each kind of choice that was not kdens', one side against the other. */
export function choices(rules, A, B, times = 1, by = h => h) {
  const a = A.filter(h => h.an).slice(-DEEP), b = B.filter(h => h.an).slice(-DEEP), K = KINDS.length, take = (l, cl) => l.map(h => { const y = new Float64Array(K + 1), t = new Float64Array(K + 1), big = []; let c = 0; for (const r of spots(rules, h)) if (!r.same) { const q = kindOf(r); c |= 1 << q; if (r.loss == null) continue; y[q] += r.loss; y[K] += r.loss; t[q] += r.tilt; t[K] += r.tilt; big.push([q, r]); } return { h, c, k: cl(h), y, t, big }; });
  const P = take(a, h => h), Q = take(b, by), ok = a.length >= 20 && b.length >= 20, lean = (l, q) => l.length ? l.reduce((t, x) => t + x.t[q], 0) / l.length : 0;
  const row = q => { const o = gap([...P.map(x => [x.k, -x.y[q], 1, 0, 0]), ...Q.map(x => [x.k, 0, 0, -x.y[q], 1])]); if (!(o.se > 0)) return { ...o, p: null }; const t = (o.hi - o.diff) / o.se, se = Math.hypot(o.se, TILT.sure * (lean(P, q) - lean(Q, q))); return { ...o, se, lo: o.diff - t * se, hi: o.diff + t * se, p: ok ? normalP(Math.abs(o.diff) / se * 1.96 / t) : null }; };
  const worst = (l, q) => { const s = new Set(); return l.flatMap(x => x.big.filter(c => c[0] === q && c[1].loss >= 0.5).map(c => ({ h: x.h, r: c[1] }))).sort((x, y) => y.r.loss - x.r.loss).filter(c => !s.has(c.h.id) && s.add(c.h.id)).slice(0, 3); };
  const list = KINDS.map(([name, text], q) => { const has = l => l.reduce((t, x) => t + (x.c >> q & 1), 0), o = row(q), x = { name, text, times: [has(P), has(Q)], ...o }; if (Math.min(...x.times) < 5) x.p = null; x.cases = o.diff < 0 ? worst(P, q) : worst(Q, q); return x; }).filter(x => x.times[0] + x.times[1] && x.diff != null), n = a.length + Math.min(a.length, b.length);
  return { n: a.length, m: b.length, total: rate([{ name: '判断の合計', ...row(K) }], n, times)[0], list: rate(list, n, times) };
}
/**
 * People against kdens, seen from several sides. walls: the same walls and seat played by the person and by kdens. share: how many people in general are
 * stronger than kdens, from how far people differ and where their middle is. ahead: how often a person ends with more points than one kdens at the table,
 * as it happened, and as the estimate of strength foretells for n hands.
 */
export function versusAI(hs, S) {
  const U = unit(hs), an = hs.filter(h => h.an), y = h => h.result.scores[h.seat], s = h => h.an.s ?? h.an.shadow.result.scores[h.seat], per = (l, f) => gap(l.map(h => [U.of(h), f(h), 1]));
  const walls = an.length ? { n: an.length, me: mean(an.map(y)), ai: mean(an.map(s)), ...pickOf(per(an, h => y(h) - s(h))), up: an.filter(h => y(h) > s(h)).length, same: an.filter(h => y(h) === s(h)).length } : null;
  // the three kdens at the table as the other side; the same person's hands stay together on both sides
  const other = hs.flatMap(h => [1, 2, 3].map(j => ({ result: h.result, seat: (h.seat + j) % 4, of: h }))), key = h => U.of(h.of ?? h), split = hs.length ? parts(hs, other, 1, key, key) : null; if (split && an.length === hs.length) split.reviewed = split.n + split.m;
  const M = matches(hs).filter(m => m.done), ahead = LENS.map(len => { const l = M.filter(m => m.len === len); return { len, n: l.length, ...pickOf(gap(l.flatMap(m => [1, 2, 3].map(j => [U.many ? U.of(m.hands[0]) : m, m.total[0] > m.total[j] ? 1 : m.total[0] === m.total[j] ? 0.5 : 0, 1])))) }; }).filter(x => x.n);
  const sk = S.sk; let share = null, people = null;
  if (sk) {
    people = sk.list.map(x => ({ id: x.id, n: x.n, raw: x.raw, est: x.est, lo: x.est - 1.96 * x.sd, hi: x.est + 1.96 * x.sd, p: PHI(x.est / x.sd) }));
    // share q of people above kdens: below x exactly when the middle is under tau * z(x)
    if (sk.k >= 10) { const G = sk.fit.grid.filter(x => x.p > 1e-7), z = p => { let a = -8, b = 8; for (let i = 0; i < 50; i++) { const m = (a + b) / 2; PHI(m) < p ? a = m : b = m; } return a; }, under = q => { const v = z(q); return G.reduce((t, x) => t + x.p * PHI((x.tau * v - x.mu) * Math.sqrt(x.W)), 0); }, at = v => { let a = 0, b = 1; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; under(m) < v ? a = m : b = m; } return (a + b) / 2; }; share = { est: G.reduce((t, x) => t + x.p * PHI(x.mu / Math.sqrt(x.tau ** 2 + 1 / x.W)), 0), lo: at(0.025), hi: at(0.975) }; }
  }
  // a hand's points are zero-sum: an edge of e is a lead of 4/3 e over each kdens
  const h = S.head, D = other.map(o => y(o.of) - o.result.scores[o.seat]), sd = D.length > 1 ? Math.sqrt(D.reduce((t, x) => t + (x - mean1(D)) ** 2, 0) / (D.length - 1)) : 0;
  const far = h && sd ? [1, 4, 16, 64, 160, 480, 1600].map(n => { const f = e => PHI(4 / 3 * e * Math.sqrt(n) / sd); return { n, est: f(h.mean), lo: f(h.lo), hi: f(h.hi) }; }) : null;
  return { walls, split, ahead, share, people, far, chance: h?.se ? PHI(h.mean / h.se) : null, n: hs.length };
}
const pickOf = ({ diff, lo, hi, se }) => ({ diff, lo: lo ?? null, hi: hi ?? null, se }), means = new WeakMap(), mean1 = l => { if (!means.has(l)) means.set(l, mean(l)); return means.get(l); };
/** People with enough hands by their actual points a hand, the best first. */
export const standing = hs => people(hs).filter(p => p.l.length >= 20).map(p => ({ id: p.id, n: p.l.length, avg: mean(p.l.map(h => h.result.scores[h.seat])) })).sort((a, b) => b.avg - a.avg);
/** Why one person is ahead of, or behind, everybody else. times: this one could have been any of the people with enough hands. */
export function why(rules, hs, id) {
  const A = hs.filter(h => h.player === id), B = hs.filter(h => h.player !== id), U = unit(B), by = U.many ? h => h.player : h => h, times = Math.max(1, people(hs).filter(p => p.l.length >= 20).length), pt = h => h.result.scores[h.seat];
  const ways = versus(rules, A, B, lucky(hs).score, times).filter(x => x.name !== '牌の運を除いた点数' && x.name !== '判断による損得'), fan = fansOf(A, B, times), n = A.length + Math.min(A.length, B.length); rate(ways, n, times); rate(fan.list, n, times);
  const won = A.filter(h => h.result.winner === h.seat).sort((a, b) => pt(b) - pt(a)).slice(0, 5), fed = A.filter(h => h.result.type === 'ron' && h.result.from === h.seat).sort((a, b) => pt(a) - pt(b)).slice(0, 5);
  return { id, times, others: U.k, many: U.many, parts: parts(A, B, times, by), choices: choices(rules, A, B, times, by), ways, fans: fan, won, fed };
}
/** Everybody's difference from the others, in the same parts. */
export function splits(rules, hs, sk) {
  const P = people(hs).filter(p => p.l.length >= 20).slice(0, 40), est = new Map(sk?.list.map(x => [x.id, x.est]) ?? []); if (P.length < 2) return [];
  const loss = new Map(hs.filter(h => h.an).map(h => [h, spots(rules, h).reduce((t, r) => t + (r.same ? 0 : r.loss ?? 0), 0)])), pt = h => h.result.scores[h.seat];
  return P.map(p => { const mine = new Set(p.l), B = hs.filter(h => !mine.has(h)), x = shares(p.l, B).f.map(g => mean(p.l.map(g)) - mean(B.map(g))), m = l => { const v = l.filter(h => loss.has(h)); return v.length >= 10 ? -mean(v.map(h => loss.get(h))) : null; }, a = m(p.l), b = m(B); return { id: p.id, n: p.l.length, est: est.get(p.id) ?? null, raw: mean(p.l.map(pt)) - mean(B.map(pt)), list: x, judged: a == null || b == null ? null : a - b }; }).sort((a, b) => (b.est ?? b.raw) - (a.est ?? a.raw));
}
/** In what do people really differ? For every measure the hands are dealt out again among the people many times: p is how often chance alone
 *  sets them as far apart as they are. spread: the standard deviation between people, with chance taken out; list: everybody, drawn towards the average. */
export async function vary(rules, hs, score, stop) {
  const P = people(hs).filter(p => p.l.length >= 10), L = P.flatMap(p => p.l), N = L.length, out = []; if (P.length < 3 || N < 60) return { k: P.length, list: [] };
  const who = new Int32Array(N); { let i = 0; P.forEach((p, k) => { for (const _ of p.l) who[i++] = k; }); }
  let s = 20270102; const rnd = k => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) % k; }, runs = Math.round(Math.max(400, Math.min(2000, 4e6 / N))), M = measures(rules, score).map(m => ({ ...m, v: L.map(m.of) }));
  const use = M.map(m => { const A = m.v.reduce((t, x) => t + x[0], 0), B = m.v.reduce((t, x) => t + x[1], 0), avg = B ? A / B : null, r = Float64Array.from(m.v, x => avg == null ? 0 : x[0] - avg * x[1]), stat = w => { const S = new Float64Array(P.length); for (let i = 0; i < N; i++) S[w[i]] += r[i]; let t = 0; for (let k = 0; k < P.length; k++) t += S[k] ** 2 / P[k].l.length; return t; }; return { ...m, avg, B, r, stat, real: stat(who), hit: 0, n: 0, ok: B >= 60 && (m.kind !== 'r' || Math.min(A, B - A) >= 20) }; });
  const q = Int32Array.from(who), go = async (list, times) => { for (let u = 0; u < times && list.length; u++) { for (let i = N - 1; i > 0; i--) { const j = rnd(i + 1), t = q[i]; q[i] = q[j]; q[j] = t; } for (const m of list) { m.n++; if (m.stat(q) >= m.real * (1 - 1e-12)) m.hit++; } if (u % 50 === 49) { await pause(); stop?.(); } } };
  await go(use.filter(m => m.ok), runs); await go(use.filter(m => m.ok && m.hit < 10), Math.round(Math.min(20000, 2e7 / N)));
  for (const m of use) {
    const g = P.map((p, k) => { let a = 0, b = 0, c = 0; for (let i = 0; i < N; i++) if (who[i] === k) { a += m.v[i][0]; b += m.v[i][1]; c++; } return { id: p.id, a, b, c }; }).filter(x => x.b > 0), s2 = m.r.reduce((t, x) => t + x * x, 0) / N;   // what one hand adds, pooled over people
    for (const x of g) { x.raw = x.a / x.b; x.v = s2 * x.c / x.b ** 2; }
    // between people: DerSimonian and Laird, and each person's own value between the average and what was seen
    const w = g.map(x => 1 / x.v), W = w.reduce((a, b) => a + b, 0), mu = g.reduce((t, x, i) => t + w[i] * x.raw, 0) / W, Q = g.reduce((t, x, i) => t + w[i] * (x.raw - mu) ** 2, 0), t2 = s2 > 0 && g.length > 2 ? Math.max(0, (Q - g.length + 1) / (W - w.reduce((a, b) => a + b * b, 0) / W)) : 0;
    const list = g.map(x => { const f = t2 / (t2 + x.v), se = Math.sqrt(f * x.v + (1 - f) ** 2 / W); return { id: x.id, n: x.b, raw: x.raw, est: mu + f * (x.raw - mu), lo: x.raw - 1.96 * Math.sqrt(x.v), hi: x.raw + 1.96 * Math.sqrt(x.v), sd: se }; }).sort((a, b) => b.est - a.est || b.raw - a.raw);
    out.push({ name: m.name, kind: m.kind, good: m.good, d: m.d, unit: m.unit, avg: mu, spread: Math.sqrt(t2), list, p: m.ok ? (1 + m.hit) / (1 + m.n) : null });
  }
  return { k: P.length, n: N, list: judge(out, N) };
}
let RULES = null;
/** Slow when reviews are there: call it after `weak`. */
export function links(hs) {
  const P = people(hs), { score } = lucky(hs);
  const use = P.filter(p => p.l.length >= 20); if (use.length < 12) return { k: use.length, list: null };
  const half = (l, o) => l.filter((_, i) => i % 2 === o), av = (l, f) => { const v = l.map(f).filter(x => x != null); return v.length ? v.reduce((a, b) => a + +b, 0) / v.length : null; };
  return { k: use.length, list: judge(TRAITS.map(([name, f]) => { const t = h => f(h, facts(RULES, h)[0], RULES), xs = use.map(p => [av(half(p.l, 0), t), av(half(p.l, 1), score), av(half(p.l, 1), t), av(half(p.l, 0), score)]).filter(x => x.every(v => v != null)); return xs.length < 12 ? { name, p: null, k: xs.length } : { name, k: xs.length, ...pairs(xs) }; }), hs.length) };
}
export const setRules = r => { RULES = r; };

/** Replays the hands for `style` in slices, so that the page stays alive. */
export const prepare = (rules, hs, tell) => each(hs, h => facts(rules, h), tell);
/** Ways of playing against the three kdens at the same tables. */
export function style(rules, hs) {
  const U = unit(hs), list = METRICS.map(([name, kind, good, d, f]) => {
    const o = gap(hs.map(h => { const F = facts(rules, h), x = [0, 0]; for (let j = 1; j < 4; j++) { const [a, b] = f(h.result, (h.seat + j) % 4, F[j]); x[0] += +a; x[1] += b; } const [a, b] = f(h.result, h.seat, F[0]); return [U.of(h), +a, b, ...x]; }));
    const ok = hs.length >= 20 && o.n >= 20 && o.m >= 20 && o.se > 0 && (kind !== 'r' || [o.got, o.n - o.got, o.its, o.m - o.its].every(x => x >= 5));
    return { name, kind, good, d, ...o, near: o.ai ? Math.abs(o.ai) * 0.1 : null, need: ok ? need(o.se, hs.length, Math.abs(o.ai) * 0.1) : null, p: ok && name !== '配牌の向聴数' ? o.pv : null, luck: name === '配牌の向聴数' };
  });
  const c = pace(rules, hs, 'ready'), w = pace(rules, hs, 'win');
  return { U, list: judge(list, hs.length), ready: c, win: w, waits: byWaits(rules, hs, U.of), calls: byCalls(rules, hs, U.of) };
}
/** Fans of wins, as shares of the players' wins and of kdens' wins. */
export function fans(hs) {
  const U = unit(hs), won = hs.filter(h => h.result.type !== 'draw'), my = h => h.result.winner === h.seat, W = won.filter(my).length, V = won.length - W, ids = new Map();
  for (const h of won) for (const [id] of h.result.fans) { if (!ids.has(id)) ids.set(id, [0, 0]); ids.get(id)[my(h) ? 0 : 1]++; }
  const list = [...ids].map(([id, [a, b]]) => {
    const o = { id, name: FAN_JP[id], pt: FAN_PT[id], a, b, me: W ? a / W : null, ai: V ? b / V : null, p: null };
    if (a + b >= 10 && W >= 20 && V >= 20) {
      o.p = fisherP(a, W, b, V);
      if (U.many && a >= 5 && b >= 5) { const g = gap(won.map(h => { const x = h.result.fans.some(f => f[0] === id), m = my(h); return [U.of(h), m && x, m, !m && x, !m]; })); if (g.se) o.p = Math.max(o.p, g.pv); }
    }
    return o;
  });
  const s = compute(hs.map(h => ({ ...h, an: undefined })));
  return { U, W, V, list: judge(list, hs.length).sort((a, b) => (b.me + b.ai) - (a.me + a.ai)), bands: s.bands };
}
export const DEEP = 2000;
/** Situations and habits from the reviews of the latest hands. */
export async function weak(rules, hs, tell) {
  const an = hs.filter(h => h.an).slice(-DEEP), u = unit(an), many = u.k >= 15 && u.eff >= 8, of = many ? h => h.player : undefined;
  await each(an, h => spots(rules, h), tell);
  if (!an.length) return { n: 0, many, k: 0, spots: [], habits: [] };
  const S = situations(rules, an, of); await pause();
  const H = habits(rules, an, of), R = an.flatMap(h => spots(rules, h)), name = o => o.fan ? (o.fan === 34 ? '全不靠・組合龍' : o.fan === 49 ? '混一色・清一色' : FAN_JP[o.fan]) + (o.dir > 0 ? 'を見落としやすい' : 'にこだわりすぎ') : o.text[0];
  const lv = o => o.sure ? 'sure' : o.hint ? 'hint' : o.p != null ? 'open' : 'few';
  // how often, and against how often the other way round
  return { n: an.length, many, k: u.k, same: R.length ? R.filter(r => r.same).length / R.length : null, moves: R.length,
    spots: S.map(o => { const se = o.p != null && Math.abs(o.z) > 1e-6 ? Math.abs(o.diff / o.z) : null, t = se ? tOf(Math.max(5, (many ? u.k : o.hands) - 1)) : 0; return { name: o.name, kind: o.kind, n: o.n, same: o.same, expect: o.expect, diff: o.diff, p: o.p, adj: o.adj, lo: se && o.diff - t * se, hi: se && o.diff + t * se, level: lv(o) }; }),
    habits: H.list.filter(o => o.p != null).map(o => ({ name: name(o), tip: o.text?.[1] ?? null, cases: o.cases ?? [], n: o.dir < 0 ? o.less : o.more, other: o.dir < 0 ? o.more : o.less, p: o.p, level: lv(o) })),
    learn: judge([{ name: 'kdensとの一致率(難しさをそろえたもの)', unit: 'ポイント', scale: 100, ...slope(people(an).map(p => p.l.map(h => { const r = spots(rules, h); return r.length ? r.reduce((t, x) => t + x.same - x.top, 0) / r.length : null; }).filter(x => x != null))) }], an.length), cost: cost(rules, an, of ?? (h => h)) };
}
/** One line per person. */
export function table(rules, hs, sk, deep = true) {
  const est = new Map(sk?.list.map(x => [x.id, x]) ?? []);
  return people(hs).map(p => { const n = p.l.length, r = p.l.map(h => h.result), me = (h, f) => p.l.filter(f).length, w = p.l.filter(h => h.result.winner === h.seat), q = (deep ? p.l.filter(h => h.an).slice(-300) : []).flatMap(h => spots(rules, h)), e = est.get(p.id); return { id: p.id, n, avg: mean(p.l.map(h => h.result.scores[h.seat])), win: wilson(w.length, n), lose: wilson(me(0, h => h.result.type === 'ron' && h.result.from === h.seat), n), fan: w.length ? mean(w.map(h => h.result.fan)) : null, open: wilson(p.l.filter(h => facts(rules, h)[0].open > 0).length, n), melds: mean(p.l.map(h => facts(rules, h)[0].open)), agree: q.length ? q.filter(x => x.same).length / q.length : deep ? null : undefined, days: p.days.size, first: day(p.l[0].at), last: day(p.l.at(-1).at), est: e?.est ?? null, sd: e?.sd ?? null }; });
}
/** Places in matches of 4 and 16 hands that were played to the end. */
export function places(hs) { const m = matches(hs).filter(m => m.done && m.len > 1); return { n: m.length, list: [1, 2, 3, 4].map(r => wilson(m.filter(x => x.rank === r).length, m.length)), rank: m.length ? describe(m.map(x => x.rank)) : null }; }
/** Who comes back: among people whose first day is at least `days` ago, those who played again on one of the next `days` days. */
export function returns(hs, days, today) {
  const P = people(hs), t = Date.parse(today), old = P.map(p => [...p.days].sort()).filter(d => t - Date.parse(d[0]) >= days * 864e5);
  return wilson(old.filter(d => d.some(x => { const g = (Date.parse(x) - Date.parse(d[0])) / 864e5; return g > 0 && g <= days; })).length, old.length);
}
/** Time until people play again, with those counted whose time is not over yet (Kaplan–Meier): share back within 1…30 days and its 95% range. */
export function back(hs, today) {
  const t = Date.parse(today), D = people(hs).map(p => { const d = [...p.days].sort(), f = Date.parse(d[0]); return d[1] ? [(Date.parse(d[1]) - f) / 864e5, true] : [(t - f) / 864e5, false]; }), out = [{ d: 0, r: 0, lo: 0, hi: 0, left: D.length }]; let S = 1, v = 0;
  for (let d = 1; d <= 30; d++) { const left = D.filter(x => x[0] >= d).length, e = D.filter(x => x[1] && x[0] === d).length; if (left < 5) break; S *= 1 - e / left; if (left > e) v += e / (left * (left - e)); const q = S > 0 && S < 1 ? 1.96 * Math.sqrt(v) / Math.abs(Math.log(S)) : null; out.push({ d, left, r: 1 - S, lo: q == null ? 1 - S : 1 - S ** Math.exp(-q), hi: q == null ? 1 - S : 1 - S ** Math.exp(q) }); }
  return { k: D.length, list: out };
}
/** Longer matches played to the end, among those begun more than a day ago; and how many hands people play on a day they come. */
export function habit(hs, now) {
  const m = matches(hs).filter(m => m.len > 1 && now - Math.max(...m.hands.map(h => h.at)) > 864e5), d = new Map(); for (const h of hs) { const k = h.player + day(h.at); d.set(k, (d.get(k) || 0) + 1); }
  const v = [...d.values()].sort((a, b) => a - b), q = p => v.length ? v[Math.min(v.length - 1, Math.floor(p * v.length))] : null;
  return { done: wilson(m.filter(m => m.done).length, m.length), mid: q(0.5), top: q(0.9), lens: LENS.map(n => hs.filter(h => h.len === n).length) };
}
/** The last seven full days against the seven before. Daily counts swing more than pure chance, and that is measured from the days themselves. */
export function week(d) {   // d: daily counts, oldest first, full days only
  if (d.length < 14) return null;
  const a = d.slice(-7), b = d.slice(-14, -7), A = a.reduce((x, y) => x + y, 0), B = b.reduce((x, y) => x + y, 0); if (A < 10 || B < 10) return { a: A, b: B, ratio: null };
  const chi = l => { const m = mean(l); return l.reduce((t, x) => t + (x - m) ** 2 / m, 0); }, phi = Math.max(1, (chi(a) + chi(b)) / 12), se = Math.sqrt(phi * (1 / A + 1 / B)), l = Math.log(A / B), t = tOf(12);
  return { a: A, b: B, ratio: A / B, lo: Math.exp(l - t * se), hi: Math.exp(l + t * se), p: tP(l / se, 12) };
}
export { day };

/** The names players chose, by their number: the newest one of each. Who has the same as somebody else keeps the number beside it. of: the name sent with a hand. */
export function called(hs, of, names) {
  const at = new Map(), out = new Map(), times = new Map();
  for (const h of hs) { const n = nameOf(of(h)); if (n && !(at.get(h.player)?.at > h.at)) at.set(h.player, { at: h.at, n }); }
  for (const { n } of at.values()) times.set(n, (times.get(n) ?? 0) + 1);
  for (const [id, { n }] of at) out.set(names.get(id), times.get(n) > 1 || /^P\d+$/.test(n) ? `${n}(${names.get(id)})` : n);
  return out;
}
