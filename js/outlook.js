// What a hand can still become, in numbers: a win needs 8 fan, so the distance to fans that bring them counts, not only the distance to any win.
import { unseen } from './analysis.js?v=61afb5eb';
import { distances, AIMS } from './yaku.js?v=61afb5eb';

const HONOR = t => t >= 27, cap = (x, m) => Math.min(x, m) / m;
const seen = new WeakMap();   // the discards of one hand lead to the same ready hands again and again
/** What a ready hand waits for: [tile, live copies, enough for a win on a discard, fan when drawn] for each, or null when it is not ready. */
function waiting(rules, h, me, rest, packs) {
  let memo = seen.get(h); if (memo?.at !== h.log.length || memo.me !== me) seen.set(h, memo = { at: h.log.length, me, map: new Map() });
  const key = String.fromCharCode(...rest.slice().sort((a, b) => a - b)); let l = memo.map.get(key);
  if (l === undefined) memo.map.set(key, l = rules.waits(rest)?.flatMap(u => {
    const n = unseen(h, me, u); if (!n) return [];
    const o = { last: h.shown[u] === 3, quan: h.quan, seat: me }, b = rules.fan(packs, rest, u, { ...o, self: true }).total; return [[u, n, rules.fan(packs, rest, u, o).total >= 8, b]];
  }) ?? null);
  return l;
}
/** Its live tiles that win with 8 fan: [as a discard, drawn, sum of fan x tiles (drawn)], `ahead`: a tile just taken. */
function waits(rules, h, me, rest, packs, ahead) {
  const l = waiting(rules, h, me, rest, packs); if (!l) return null;
  let ron = 0, own = 0, sum = 0;
  for (const [u, n0, a, b] of l) { const n = n0 - (ahead === u ? 1 : 0); if (n <= 0) continue; if (a) ron += n; if (b >= 8) { own += n; sum += n * b; } }
  return [ron, own, sum];
}
/** The live tiles a ready hand wins on with 8 fan: [tile, unseen copies] for each; empty when it is not ready or never gets there. */
export const wins8 = (rules, h, me, hand) => (waiting(rules, h, me, hand, h.packs[me]) ?? []).filter(([, , ron, own]) => ron || own >= 8).map(([u, n]) => [u, n]);
const WANTED = new Set(AIMS);
/** How many live tiles bring the nearest hands with 8 fan closer. */
function reach(hand, packs, left, d) {
  const v = AIMS.map(a => [d[a], a]).sort((a, b) => a[0] - b[0]), lo = v[0][0]; if (lo >= 9) return new Array(10).fill(0);
  const near = v.filter(x => x[0] === lo).slice(0, 4).map(x => x[1]), next = v.filter(x => x[0] === lo + 1).slice(0, 3).map(x => x[1]), set = new Set([...near, ...next]), hit = Object.fromEntries(near.map(a => [a, 0]));
  let un = 0, un2 = 0, kinds = 0;
  for (let u = 0; u < 34; u++) {
    if (!left[u]) continue; const e = distances([...hand, u], packs, left, lo + 1, set); let a = 0, b = 0;
    for (const x of near) if (e[x] < lo) { hit[x] += left[u]; a = 1; } for (const x of next) if (e[x] <= lo) b = 1;
    un += a * left[u]; kinds += a; un2 += b * left[u];
  }
  const s = near.map(a => hit[a]).sort((a, b) => b - a);
  return [un / 40, s[0] / 30, (s[1] ?? 0) / 30, kinds / 12, un2 / 40, near.length / 4, next.length / 3, lo <= 1 ? un / 20 : 0, lo === 2 ? un / 30 : 0, lo === 3 ? un / 40 : 0];
}
export const LOOK = 72;
/** hand: the standing tiles after the discard (13, 10, ...). */
export function outlook(rules, h, me, hand) {
  const packs = h.packs[me], f = [], left = Array.from({ length: 34 }, (_, t) => unseen(h, me, t)), d = distances(hand, packs, left, 9, WANTED), v = AIMS.map(a => d[a]).sort((a, b) => a - b), s = rules.shanten(hand);
  for (const a of AIMS) f.push(cap(d[a], 7));                                                      // 13
  f.push(cap(v[0], 7), cap(v[1], 7), cap(v[2], 7), v.filter(x => x <= v[0] + 1).length / 6, +(v[0] <= s.n + 1), (v[0] - 1 - s.n) / 5);   // 6
  // ready: how many tiles win and for how much; one away: the same after the best next step
  let ron = 0, own = 0, fan = 0, step = 0, stepFan = 0, ways = 0, good = 0;
  if (s.n === 0) { const w = waits(rules, h, me, hand, packs, -1); ron = w[0]; own = w[1]; fan = own ? w[2] / own : 0; }
  if (s.n === 1) for (const u of s.useful) {
    if (!left[u]) continue; let top = 0, size = 0; const all = [...hand, u];
    for (const t of new Set(all)) { const r = all.slice(); r.splice(r.indexOf(t), 1); const w = waits(rules, h, me, r, packs, u); if (!w) continue; const x = w[1] + w[0]; if (x > top) { top = x; size = w[2] / Math.max(1, w[1]); } }
    step += left[u] * top; stepFan += left[u] * top * size; if (top) { ways += left[u]; good++; }
  }
  f.push(+(s.n === 0), ron / 6, own / 6, +(own > 0), fan / 24, +(s.n === 0 && !own), step / 80, step ? stepFan / step / 24 : 0, ways / 16, good / 8, +(s.n === 1 && !step));   // 11
  // what the hand is made of
  const c = new Array(34).fill(0); for (const t of hand) c[t]++; const suit = [0, 1, 2].map(k => c.slice(k * 9, k * 9 + 9).reduce((a, b) => a + b, 0)), seat = 27 + me, round = 27 + h.quan;
  const open = packs.filter(p => !p.hidden).length, own3 = t => packs.some(p => p.t > 1 && p.tile === t) || c[t] > 2, two = t => c[t] === 2 && left[t] > 0;
  f.push(Math.max(...suit) / 13, Math.min(...suit) / 5, c.slice(27).reduce((a, b) => a + b, 0) / 6, c.filter(x => x > 1).length / 6, c.filter(x => x > 2).length / 3);   // 5
  const worth = [seat, round, 31, 32, 33]; f.push(worth.filter(own3).length / 2, worth.filter(two).length / 2, packs.filter(p => p.t === 3).length / 2, packs.filter(p => p.hidden).length / 2, open / 4, packs.filter(p => p.t > 1).length / 4, packs.filter(p => p.t === 1).length / 4);   // 7
  const ms = new Set(packs.filter(p => p.tile < 27).map(p => Math.floor(p.tile / 9))); f.push(ms.size / 3, +(open === 0), h.walls[me].length / 20, h.rivers[me].length / 20);   // 4
  // the others: melds, the same suit in them, dragons and winds shown, tiles just held back
  for (let i = 1; i < 4; i++) { const q = (me + i) % 4, P = h.packs[q], m = P.length, su = [0, 1, 2].map(k => P.filter(p => p.tile < 27 && Math.floor(p.tile / 9) === k).length), r = h.rivers[q].slice(-6); f.push(m / 4, m > 1 ? Math.max(...su) / m : 0, P.filter(p => p.t > 1 && HONOR(p.tile)).length / 2, r.filter(x => x.tsumogiri).length / 6, h.rivers[q].length / 20); }   // 15
  f.push(left.slice(27).reduce((a, b) => a + b, 0) / 28);
  return [...f, ...reach(hand, packs, left, d)];
}
