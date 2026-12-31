// Review of a finished hand: kdens' opinion on every decision, and the same walls played by kdens in your seat.
import { Hand, replay, unpackWalls } from './engine.js';

const r3 = x => Math.round(x * 1000) / 1000;

export async function analyze(rules, ai, rec, onProgress = () => {}) {
  const jobs = [];
  replay(rules, rec, (h, c) => {
    const legal = h.options[rec.seat];
    if (legal.length > 1) jobs.push({ obs: h.obs[rec.seat].slice(), legal: legal.slice(), act: c[rec.seat], k: h.stepNo ?? 0 });
    h.stepNo = (h.stepNo ?? 0) + 1;
  });
  const d = [];
  for (const j of jobs) {
    const p = await ai.probs(j.obs, j.legal, 2);
    const top = p.map((v, i) => [j.legal[i], v]).sort((a, b) => b[1] - a[1]);
    d.push({ k: j.k, a: j.act, p: r3(p[j.legal.indexOf(j.act)]), t: top.slice(0, 5).map(([a, v]) => [a, r3(v)]) });
    onProgress(d.length / jobs.length * 0.4);
  }
  // Shadow game: all four seats are kdens, so the result is fixed by the walls alone.
  const h = new Hand(rules, { quan: rec.quan, walls: unpackWalls(rec.walls) });
  let n = 0;
  while (h.phase !== 'end') {
    const c = {};
    for (const p of h.deciders()) c[p] = await ai.choose(h.obs[p], h.options[p], 2);
    h.step(c);
    onProgress(0.4 + 0.6 * Math.min(1, ++n / 75));
  }
  return { v: 1, d, shadow: { moves: h.moves, result: h.result } };
}

/** match 一致 / close 次善 / doubt 疑問 / far 大差, by how the chosen move compares with kdens' favourite. */
export function grade(x) {
  if (x.a === x.t[0][0]) return 'match';
  const r = x.p / x.t[0][1];
  return r >= 0.5 ? 'close' : r >= 0.1 ? 'doubt' : 'far';
}
export function summary(an) {
  const n = an.d.length, g = { match: 0, close: 0, doubt: 0, far: 0 };
  let s = 0;
  for (const x of an.d) { g[grade(x)]++; s += x.p / x.t[0][1]; }
  return { n, ...g, rate: n ? g.match / n : null, score: n ? s / n * 100 : null };
}
