// Review of a finished hand: kdens' opinion on every decision, how the hand is likely to end, how dangerous each
// discard is, and the same walls played by kdens in your seat.
import { Hand, replay, unpackWalls, A } from './engine.js?v=87b2cca5';

const r3 = x => Math.round(x * 1000) / 1000, r4 = x => Math.round(x * 10000) / 10000;

/** Tiles of `t` that seat `me` cannot see yet. */
export function unseen(h, me, t) {
  let n = 4 - h.shown[t] - h.hands[me].filter(x => x === t).length;
  for (const k of h.packs[me]) if (k.hidden && k.tile === t) n -= 4;
  return Math.max(0, n);
}
/** What the player to move can count on their own: 22 numbers about the hand, the turn and everybody's melds. */
export function situation(rules, h, me) {
  const hand = h.hands[me];
  let best = 9, live = 0, ron = 0, tsumo = 0;
  for (const t of new Set(hand)) {
    const rest = hand.slice(); rest.splice(rest.indexOf(t), 1);
    const s = rules.shanten(rest);
    if (s.n > best) continue;
    if (s.n < best) { best = s.n; live = 0; }
    live = Math.max(live, s.useful.reduce((a, u) => a + unseen(h, me, u), 0));
    if (s.n === 0) {
      let r = 0, z = 0;
      for (const u of s.useful) {
        const n = unseen(h, me, u), o = { last: h.shown[u] === 3, quan: h.quan, seat: me };
        if (!n) continue;
        if (rules.fan(h.packs[me], rest, u, o).total >= 8) r += n;
        if (rules.fan(h.packs[me], rest, u, { ...o, self: true }).total >= 8) z += n;
      }
      ron = Math.max(ron, r); tsumo = Math.max(tsumo, z);
    }
  }
  const f = new Array(22).fill(0), turn = h.rivers[me].length;
  f[Math.min(best, 5)] = 1;
  f[6] = live / 30; f[7] = best === 1 ? live / 30 : 0; f[8] = ron / 8; f[9] = tsumo / 8; f[10] = +(ron > 0); f[11] = +(tsumo > 0);
  f[12] = turn / 20; f[13] = turn * Math.min(best, 4) / 40; f[14] = h.walls[me].length / 20; f[15] = h.packs[me].length / 4;
  for (let i = 1; i < 4; i++) { const n = h.packs[(me + i) % 4].length; f[15 + i] = n / 4; f[19] = Math.max(f[19], +(n >= 3)); }
  f[20] = +(h.phase === 'self' && h.options[me].includes(A.HU)); f[21] = +(best === 0) * turn / 20;
  return f;
}
/** Small network on kdens' last hidden layer and situation() -> chances of [you win, you deal in, others settle it, draw]. Made by tools/train_outcome.py. */
export class Outcome {
  constructor(buf) { this.f = new Float32Array(buf); this.I = 534; this.H = (this.f.length - 2 * this.I - 4) / (this.I + 5); }
  of(hidden, situ) {
    const { f, H, I } = this, x = [...hidden, ...situ], h = new Float64Array(H), z = [0, 0, 0, 0], W = 2 * I, B = W + I * H, V = B + H, C = V + 4 * H;
    for (let i = 0; i < I; i++) { const v = (x[i] - f[i]) * f[I + i]; if (v) for (let k = 0; k < H; k++) h[k] += v * f[W + i * H + k]; }
    for (let k = 0; k < H; k++) { const v = Math.max(0, h[k] + f[B + k]); for (let c = 0; c < 4; c++) z[c] += v * f[V + k * 4 + c]; }
    const m = Math.max(...z.map((v, c) => z[c] = v + f[C + c])), e = z.map(v => Math.exp(v - m)), s = e.reduce((a, b) => a + b);
    return e.map(v => v / s);
  }
}

export const AN_V = 2;
/** tools: {rules, ai, risk, outcome}. A review made by an older version is completed, not repeated. */
export async function analyze({ rules, ai, risk, outcome }, rec, onProgress = () => {}) {
  const jobs = [], old = rec.an?.shadow;
  replay(rules, rec, (h, c) => {
    const legal = h.options[rec.seat];
    if (legal.length > 1) jobs.push({ obs: h.obs[rec.seat].slice(), legal: legal.slice(), act: c[rec.seat], k: h.stepNo ?? 0, own: h.phase === 'self', situ: h.phase === 'self' && situation(rules, h, rec.seat) });
    h.stepNo = (h.stepNo ?? 0) + 1;
  });
  const d = [], [w1, w2] = old ? [0.3, 0] : [0.25, 0.35];
  for (const j of jobs) {
    const p = await ai.probs(j.obs, j.legal, 2);
    const top = p.map((v, i) => [j.legal[i], v]).sort((a, b) => b[1] - a[1]);
    d.push({ k: j.k, a: j.act, p: r3(p[j.legal.indexOf(j.act)]), t: top.slice(0, 5).map(([a, v]) => [a, r3(v)]) });
    if (j.own && outcome) d.at(-1).o = outcome.of((await ai.logits(j.obs, 2)).hidden, j.situ).map(r3);
    onProgress(d.length / jobs.length * w1);
  }
  // Shadow game: all four seats are kdens, so the result is fixed by the walls alone.
  let shadow = old;
  if (!shadow) {
    const h = new Hand(rules, { quan: rec.quan, walls: unpackWalls(rec.walls) });
    let n = 0;
    while (h.phase !== 'end') {
      const c = {};
      for (const p of h.deciders()) c[p] = await ai.choose(h.obs[p], h.options[p], 2);
      h.step(c);
      onProgress(w1 + w2 * Math.min(1, ++n / 75));
    }
    shadow = { moves: h.moves, result: h.result };
  }
  let v = AN_V, n = 0;
  try {
    for (const [i, j] of jobs.entries()) if (j.own) {
      const tiles = j.legal.filter(a => a >= A.PLAY && a < A.CHI).map(a => a - A.PLAY), r = await risk.of(j.obs, tiles);
      d[i].r = tiles.flatMap((t, x) => [t, r4(r[x])]);
      onProgress(w1 + w2 + (1 - w1 - w2) * (i + 1) / jobs.length);
    }
  } catch (e) { console.warn(e); v = 1; for (const x of d) delete x.r; }     // keep the rest; tried again next time
  return { v, d, shadow };
}
/** Chance that discarding `t` at decision `x` is won on, or null when it was not estimated. */
export function riskOf(x, t) { if (x.r) for (let i = 0; i < x.r.length; i += 2) if (x.r[i] === t) return x.r[i + 1]; return null; }
/** Summed danger of the tiles you threw, and of the ones kdens would have thrown in the same spots. */
export function danger(an) {
  let me = 0, ai = 0, n = 0;
  for (const x of an.d) if (x.r) {
    const top = x.t[0][0], a = x.a >= A.PLAY && x.a < A.CHI, b = top >= A.PLAY && top < A.CHI;
    if (a) me += riskOf(x, x.a - A.PLAY);
    if (b) ai += riskOf(x, top - A.PLAY);
    n++;
  }
  return { n, me, ai };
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
