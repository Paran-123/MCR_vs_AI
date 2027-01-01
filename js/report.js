// What can be said about everybody who plays on the public site (shown by owner.html, after signing in).
// Hands of one person resemble each other, so wherever there are enough people the error is counted in people, not in hands.
import { Hand, unpackWalls } from './engine.js?v=8b94e6cd';
import { describe, wilson, compute, matches, facts, fisherP, tP, tOf, judge, steady, wide, need, belief, normalP, gap, KEEP } from './stats.js?v=8b94e6cd';
import { FAN_JP, FAN_PT } from './tiles.js?v=8b94e6cd';
import { METRICS, FLOW, pace } from './deep.js?v=8b94e6cd';
import { situations, spots, habits, cost } from './situ.js?v=8b94e6cd';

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
        if (![0, 1, 2, 3].includes(r.seat) || ![0, 1, 2, 3].includes(r.quan) || !Number.isFinite(r.at) || !/^[\w-]{3,60}$/.test(r.id) || w.flat().sort((a, b) => a - b).some((t, i) => t !== i >> 2)) throw 0;
        for (let i = 0; h.phase !== 'end';) { const c = {}; for (const p of h.deciders()) c[p] = r.moves[i++]; h.step(c); }
        played.set(r, x = { ...r, result: h.result, an: r.an && Array.isArray(r.an.l) ? r.an : undefined });
      }
      const old = first.get(r.id);
      if (old) { up.set(root(player), root(old.player)); if (x.an && !old.an) old.an = x.an; return; }
      x.player = player; first.set(r.id, x); hs.push(x);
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
 *  uncertain, so the answers are averaged over every spread, weighted by how well it fits (beforehand: half-normal, 3 points a hand as in stats.js). */
export function skill(groups) {
  const g = groups.filter(x => x.y.length >= 5), N = g.reduce((t, x) => t + x.y.length, 0), k = g.length;
  if (k < 2 || N - k < 20) return null;
  const m = g.map(x => mean(x.y)), s2 = g.reduce((t, x, i) => t + x.y.reduce((a, v) => a + (v - m[i]) ** 2, 0), 0) / (N - k), e = g.map(x => s2 / x.y.length), grid = [];
  for (let tau = 0.125; tau < 20; tau += 0.25) {
    const w = e.map(v => 1 / (tau * tau + v)), W = w.reduce((a, b) => a + b), mu = w.reduce((t, v, i) => t + v * m[i], 0) / W;
    grid.push({ tau, W, mu, l: -Math.log(W) / 2 + w.reduce((t, v, i) => t + Math.log(v) / 2 - v * (m[i] - mu) ** 2 / 2, 0) - tau * tau / 18 });
  }
  const top = Math.max(...grid.map(q => q.l)), all = grid.reduce((t, q) => t + (q.p = Math.exp(q.l - top)), 0), avg = f => grid.reduce((t, q) => t + q.p / all * f(q), 0);
  const both = (c, v) => { const a = avg(c); return [a, Math.sqrt(avg(q => v(q) + (c(q) - a) ** 2))]; }, cut = p => { let t = 0; for (const q of grid) if ((t += q.p / all) >= p) return q.tau; return 20; }, [mu, se] = both(q => q.mu, q => 1 / q.W);
  const list = g.map((x, i) => { const f = q => q.tau ** 2 / (q.tau ** 2 + e[i]), [est, sd] = both(q => q.mu + f(q) * (m[i] - q.mu), q => f(q) * e[i] + (1 - f(q)) ** 2 / q.W); return { id: x.id, n: x.y.length, raw: m[i], est, sd }; });
  return { k, mu, se, tau: avg(q => q.tau), lo: cut(0.025), hi: cut(0.975), sd: Math.sqrt(s2), list: list.sort((a, b) => b.est - a.est) };
}
const day = t => new Date(+new Date(t) + 9 * 36e5).toISOString().slice(0, 10);

/** Players by number of hands, with a short name each. */
export function people(hs) {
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
export const CUTS = [['席', ['東', '南', '西', '北'], h => h.seat], ['対局の長さ', ['1局', '4局', '16局'], h => h.len === 1 ? 0 : h.len === 4 ? 1 : 2], ['時間帯', ['0〜5時', '6〜11時', '12〜17時', '18〜23時'], h => jst(h).getUTCHours() / 6 | 0], ['曜日', [...'月火水木金土日'], h => (jst(h).getUTCDay() + 6) % 7]];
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
/** One person's ways of playing beside everybody else's. */
export function versus(rules, mine, rest) {
  const U = unit(rest), all = [...mine, ...rest], out = METRICS.map(([name, kind, good, d, f]) => {
    const o = gap(all.map((h, i) => { const [a, b] = f(h.result, h.seat, facts(rules, h)[0]); return i < mine.length ? [h, +a, b, 0, 0] : [U.many ? h.player : h, 0, 0, +a, b]; }));
    const ok = mine.length >= 20 && o.n >= 20 && o.m >= 20 && o.se > 0 && (kind !== 'r' || [o.got, o.n - o.got, o.its, o.m - o.its].every(x => x >= 5));
    return { name, kind, good, d, ...o, p: ok && name !== '配牌の向聴数' ? o.pv : null };
  });
  return judge(out, mine.length);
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
  return { U, list: judge(list, hs.length), ready: c, win: w };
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
export function table(rules, hs, sk) {
  const est = new Map(sk?.list.map(x => [x.id, x]) ?? []);
  return people(hs).map(p => { const n = p.l.length, r = p.l.map(h => h.result), me = (h, f) => p.l.filter(f).length, w = p.l.filter(h => h.result.winner === h.seat), q = p.l.filter(h => h.an).slice(-300).flatMap(h => spots(rules, h)), e = est.get(p.id); return { id: p.id, n, avg: mean(p.l.map(h => h.result.scores[h.seat])), win: wilson(w.length, n), lose: wilson(me(0, h => h.result.type === 'ron' && h.result.from === h.seat), n), fan: w.length ? mean(w.map(h => h.result.fan)) : null, open: wilson(p.l.filter(h => facts(rules, h)[0].open > 0).length, n), agree: q.length ? q.filter(x => x.same).length / q.length : null, days: p.days.size, first: day(p.l[0].at), last: day(p.l.at(-1).at), est: e?.est ?? null, sd: e?.sd ?? null }; });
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
  return { done: wilson(m.filter(m => m.done).length, m.length), mid: q(0.5), top: q(0.9), lens: [1, 4, 16].map(n => hs.filter(h => h.len === n).length) };
}
/** The last seven full days against the seven before. Daily counts swing more than pure chance, and that is measured from the days themselves. */
export function week(d) {   // d: daily counts, oldest first, full days only
  if (d.length < 14) return null;
  const a = d.slice(-7), b = d.slice(-14, -7), A = a.reduce((x, y) => x + y, 0), B = b.reduce((x, y) => x + y, 0); if (A < 10 || B < 10) return { a: A, b: B, ratio: null };
  const chi = l => { const m = mean(l); return l.reduce((t, x) => t + (x - m) ** 2 / m, 0); }, phi = Math.max(1, (chi(a) + chi(b)) / 12), se = Math.sqrt(phi * (1 / A + 1 / B)), l = Math.log(A / B), t = tOf(12);
  return { a: A, b: B, ratio: A / B, lo: Math.exp(l - t * se), hi: Math.exp(l + t * se), p: tP(l / se, 12) };
}
export { day };
