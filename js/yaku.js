// How many tiles a hand still needs for a win that contains a given fan: what a discard keeps open and what it gives up.
const CHI = [], PENG = [];
for (let s = 0; s < 3; s++) for (let r = 0; r < 7; r++) CHI.push([s * 9 + r, s * 9 + r + 1, s * 9 + r + 2]);
for (let t = 0; t < 34; t++) PENG.push([t, t, t]);
const SETS = [...CHI, ...PENG], seq = (s, r) => [s * 9 + r, s * 9 + r + 1, s * 9 + r + 2], PERM = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]], range = n => Array.from({ length: n }, (_, i) => i);
const end = t => t >= 27 || t % 9 === 0 || t % 9 === 8, suitOf = t => t < 27 ? Math.floor(t / 9) : t < 31 ? 3 : 4;
/** Three fixed sequences, one more set and a pair. */
const TRIOS = {
  50: PERM.flatMap(p => range(5).map(r => p.map((s, i) => seq(s, r + i)))),                          // 三色三歩高
  41: range(7).map(r => [0, 1, 2].map(s => seq(s, r))),                                              // 三色三同順
  39: PERM.map(p => p.map((s, i) => seq(s, i * 3))),                                                 // 花龍
  28: range(3).map(s => [0, 3, 6].map(r => seq(s, r))),                                              // 清龍
  30: range(3).flatMap(s => [[1, 5], [2, 3]].flatMap(([d, n]) => range(n).map(r => [0, 1, 2].map(i => seq(s, r + i * d))))),   // 一色三歩高
};
/** Four sets and a pair, all from the allowed ones. */
const LIMITS = { 36: t => t < 27 && t % 9 > 4, 37: t => t < 27 && t % 9 < 4 };                          // 大于五 小于五
const KNIT = PERM.map(p => p.flatMap((s, i) => [0, 3, 6].map(r => s * 9 + i + r)));
/** Fans followed, by their id in tiles.js. 34 stands for 全不靠, 七星不靠 and 組合龍; 49 for 清一色 too. */
export const AIMS = [50, 41, 39, 28, 30, 49, 51, 48, 55, 19, 34, 36, 37];
export const MEANS = { 34: [34, 20, 35], 49: [49, 22], 36: [36, 25], 37: [37, 27] };

/** Fewest missing tiles for m sets (from `sets`) and a pair (of tiles that pass `pair`). `max`: give up at this many. */
function fill(c, m, sets, pair, max) {
  const use = [];
  let best = max;
  const ends = () => { let p = 2; for (let t = 0; t < 34 && p; t++) if (pair(t) && c[t] > 0) p = Math.min(p, c[t] > 1 ? 0 : 1); return p; };
  const go = (k, from, miss) => {
    if (miss >= best) return;
    if (!k) { best = Math.min(best, miss + ends()); return; }
    for (let i = from; i < use.length; i++) { const s = use[i]; let d = 0; for (const t of s) if (c[t]-- <= 0) d++; go(k - 1, i, miss + d); for (const t of s) c[t]++; }
  };
  for (const s of sets) if (s.some(t => c[t] > 0)) use.push(s);
  // A set with nothing in hand costs 3.
  for (let bare = 0; bare <= m; bare++) go(m - bare, 0, bare * 3);
  return best;
}
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
/** hand: standing tiles after the discard; packs: melds; left(t): copies not seen. Returns {fan: missing tiles}, 99 when out of reach. */
export function distances(hand, packs, left, max = 99, only = null) {
  const c = new Int8Array(34), out = {}; for (const t of hand) c[t]++;
  const open = packs.map(p => p.t === 1 ? [p.tile - 1, p.tile, p.tile + 1] : [p.tile, p.tile, p.tile]), m = 4 - open.length;
  for (const id in TRIOS) if (!only || only.has(+id)) {
    let best = max;
    for (const trio of TRIOS[id]) {
      const rest = trio.slice(); let other = 0;
      for (const o of open) { const i = rest.findIndex(s => same(s, o)); if (i >= 0) rest.splice(i, 1); else other++; }
      if (other > 1) continue;
      let miss = 0; const d = c.slice();
      for (const s of rest) for (const t of s) if (d[t]-- <= 0) miss++;
      if (miss >= best) continue;
      let ok = true; for (const s of rest) for (const t of s) if (d[t] < 0 && left[t] < -d[t]) ok = false;
      if (!ok) continue;
      for (let t = 0; t < 34; t++) if (d[t] < 0) d[t] = 0;
      best = Math.min(best, miss + fill(d, 1 - other, SETS, () => true, best - miss));
    }
    out[id] = best;
  }
  const limited = ok => { if (!open.every(s => s.every(ok))) return max; return fill(c, m, SETS.filter(s => s.every(ok)), ok, max); };
  for (const id in LIMITS) if (!only || only.has(+id)) out[id] = limited(LIMITS[id]);
  if (!only || only.has(49)) {
  const big = [0, 1, 2].map(s => c.slice(s * 9, s * 9 + 9).reduce((a, b) => a + b, 0)), fits = [0, 1, 2].filter(s => open.every(o => o[0] >= 27 || suitOf(o[0]) === s)).sort((a, b) => big[b] - big[a])[0];
  out[49] = fits == null ? max : limited(t => t >= 27 || suitOf(t) === fits); }
  if (!only || only.has(48)) { let bad = false, sets = 0; for (const o of open) if (o[0] !== o[1]) bad = true;
    const v = [...c].sort((a, b) => b - a); for (let i = 0; i < m; i++) sets += Math.max(0, 3 - v[i]); out[48] = bad ? max : Math.min(max, sets + Math.max(0, 2 - v[m])); }
  if (!only || only.has(51)) { // 五門斉: one of the five groups is the pair, each of the others one set
    const has = [0, 1, 2, 3, 4].map(() => 0); let twice = false; for (const o of open) { const s = suitOf(o[0]); if (has[s]++) twice = true; }
    const set = [0, 1, 2, 3, 4].map(g => Math.min(3, ...SETS.filter(s => suitOf(s[0]) === g).map(s => { const d = c.slice(); let n = 0; for (const t of s) if (d[t]-- <= 0) n++; return n; }))), two = [0, 1, 2, 3, 4].map(g => { let p = 2; for (let t = 0; t < 34; t++) if (suitOf(t) === g) p = Math.min(p, Math.max(0, 2 - c[t])); return p; });
    let best = max; if (!twice) for (let g = 0; g < 5; g++) if (!has[g]) { let n = two[g]; for (let q = 0; q < 5; q++) if (q !== g && !has[q]) n += set[q]; best = Math.min(best, n); } out[51] = best; }
  if (!only || only.has(55)) { const sets = [...CHI.filter(s => end(s[0]) || end(s[2])), ...PENG.filter(s => end(s[0]))]; out[55] = open.every(o => o.some(end)) ? fill(c, m, sets, end, max) : max; }
  out[19] = max;
  if (!open.length) { const pairs = [...c].filter(n => n > 1).length, one = [...c].filter(n => n === 1).length; out[19] = 7 - pairs + Math.max(0, 7 - pairs - one); }
  if (!only || only.has(34)) { let best = max; for (const k of KNIT) { const have = k.filter(t => c[t] > 0).length, d = c.slice(); for (const t of k) if (d[t] > 0) d[t]--;
      if (!open.length) { let h = 0; for (let t = 27; t < 34; t++) if (c[t]) h++; best = Math.min(best, 14 - Math.min(14, have + h)); }
      if (open.length <= 1) best = Math.min(best, 9 - have + fill(d, 1 - open.length, SETS, () => true, 6)); } out[34] = best; }
  return out;
}
