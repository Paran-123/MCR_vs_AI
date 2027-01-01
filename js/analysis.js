// Review of a finished hand: kdens' opinion on every decision, how the hand is likely to end, how dangerous each
// discard is, and the same walls played by kdens in your seat.
import { Hand, replay, unpackWalls, A, decode } from './engine.js?v=10ec9851';

const r3 = x => Math.round(x * 1000) / 1000, r4 = x => Math.round(x * 10000) / 10000;

/** Tiles of `t` that seat `me` cannot see yet. */
export function unseen(h, me, t) {
  let n = 4 - h.shown[t] - h.hands[me].filter(x => x === t).length;
  for (const k of h.packs[me]) if (k.hidden && k.tile === t) n -= 4;
  return Math.max(0, n);
}
/** What the player to move can count on their own: 22 numbers about the hand, the turn and everybody's melds.
 *  With `cut`: the same just after discarding that tile; -1: with 13 tiles, after letting a discard go. */
export function situation(rules, h, me, cut) {
  const hand = cut === -1 ? [...h.hands[me], -1] : h.hands[me];
  let best = 9, live = 0, ron = 0, tsumo = 0;
  for (const t of cut == null ? new Set(hand) : [cut]) {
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
  const f = new Array(22).fill(0), turn = h.rivers[me].length + (cut >= 0 ? 1 : 0);
  f[Math.min(best, 5)] = 1;
  f[6] = live / 30; f[7] = best === 1 ? live / 30 : 0; f[8] = ron / 8; f[9] = tsumo / 8; f[10] = +(ron > 0); f[11] = +(tsumo > 0);
  f[12] = turn / 20; f[13] = turn * Math.min(best, 4) / 40; f[14] = h.walls[me].length / 20; f[15] = h.packs[me].length / 4;
  for (let i = 1; i < 4; i++) { const n = h.packs[(me + i) % 4].length; f[15 + i] = n / 4; f[19] = Math.max(f[19], +(n >= 3)); }
  f[20] = +(cut == null && h.phase === 'self' && h.options[me].includes(A.HU)); f[21] = +(best === 0) * turn / 20;
  return f;
}
/** kdens' view of the table just after `me` discards `t`; the game itself refreshes the view at that moment. */
export function viewAfter(h, me, t) {
  const hand = h.hands[me].slice(); hand.splice(hand.indexOf(t), 1);
  return h.seeAs(me, hand, t);
}
/**
 * Small networks on kdens' last hidden layer and situation(), both for the table just after a discard; their mean is used.
 * Made by tools/train_outcome.py, which also describes how they were checked.
 */
export class Outcome {
  constructor(buf) {
    const [K, H, dealt, others, slope, low, ...rest] = new Float32Array(buf, 0, 16), I = this.I = 534;
    Object.assign(this, { H, loss: dealt, others, slope, low, shift: rest.slice(0, 4), kind: rest.slice(4) });          // loss: mean score of a player who deals in
    this.mu = new Float32Array(buf, 64, I); this.sc = new Float32Array(buf, 64 + 4 * I, I);
    const half = h => { const e = h >> 10 & 31, m = h & 1023; return (h >> 15 ? -1 : 1) * (e ? (1 + m / 1024) * 2 ** (e - 15) : m * 2 ** -24); };
    const w = Float32Array.from(new Uint16Array(buf, 64 + 8 * I), half), n = I * H + H + 4 * H + 4 + H + 1;
    this.nets = Array.from({ length: K }, (_, k) => { let p = k * n; return [I * H, H, 4 * H, 4, H, 1].map(l => w.subarray(p, p += l)); });
  }
  /**
   * p: chances of [you win, you deal in later, others settle it, draw]; score: the expected score, given that the discard passes.
   * gap: student 0's logit for this discard minus its best discard's; kind: what led here, see KIND.
   */
  of(hidden, situ, gap = 0, kind = 0) {
    const { H, I, mu, sc } = this, x = [...hidden, ...situ].map((v, i) => (v - mu[i]) * sc[i]), z = this.shift.slice();
    let size = 0;
    for (const [W, b, V, c, S, d] of this.nets) {
      const h = new Float64Array(b), K = this.nets.length;
      for (let i = 0; i < I; i++) if (x[i]) for (let k = 0; k < H; k++) h[k] += x[i] * W[i * H + k];
      for (let j = 0; j < 4; j++) z[j] += c[j] / K;
      size += d[0] / K;
      for (let k = 0; k < H; k++) if (h[k] > 0) { for (let j = 0; j < 4; j++) z[j] += h[k] * V[k * 4 + j] / K; size += h[k] * S[k] / K; }
    }
    z[0] += this.slope * Math.max(gap, this.low) + this.kind[kind];
    const m = Math.max(...z), e = z.map(v => Math.exp(v - m)), s = e.reduce((a, b) => a + b), p = e.map(v => v / s);
    return { p, score: p[0] * size + p[1] * this.loss + p[2] * this.others };
  }
}

const KIND = { play: 0, chi: 1, peng: 1, pass: 2, gang: 3, angang: 4, bugang: 5 };
/** The hand after kong `a`, once for each tile the replacement could be: n unseen copies, f the hand with it drawn. */
export function kongDraws(h, me, a) {
  const out = [];
  for (let t = 0; t < 34; t++) {
    const n = unseen(h, me, t);
    if (!n) continue;
    const f = h.fork();
    f.walls[me][f.walls[me].length - 1] = t;
    do f.step(Object.fromEntries(f.deciders().map(p => [p, p === me ? a : A.PASS]))); while (f.phase === 'rob');
    out.push({ n, f });
  }
  return out;
}
/** An added kong is won on about twice as often as the same tile as a discard: robbing it is itself worth 8 fan, so any wait
 *  will do.  Odds ratio fitted on 3,593 added kongs of the 2026 games (67 robbed, 35 expected from the discard model). */
const ROB = 2.01, robbed = p => ROB * p / (1 - p + ROB * p);
const isKong = a => /gang/.test(decode(a).k);
/** Winning, or the discards: what is weighed after a kong. */
export const afterKong = f => f.options[f.turn].filter(a => a === A.HU || (a >= A.PLAY && a < A.CHI));

export const AN_V = 6;
/** Nothing left to compute. */
export const complete = an => (an?.v ?? 0) >= AN_V;
/** tools: {rules, ai, risk, outcome}. A review made by an older version is completed, not repeated. */
export async function analyze({ rules, ai, risk, outcome, calls }, rec, onProgress = () => {}) {
  if (rec.an?.v === 5) return withCalls(rules, calls, rec, rec.an);            // only the chances of calls are missing
  const jobs = [], old = rec.an?.shadow;
  replay(rules, rec, (h, c) => {
    const legal = h.options[rec.seat];
    if (legal.length > 1) jobs.push({ obs: h.obs[rec.seat].slice(), legal: legal.slice(), act: c[rec.seat], k: h.stepNo ?? 0, own: h.phase === 'self' });
    h.stepNo = (h.stepNo ?? 0) + 1;
  });
  // The four parts run side by side; each network works through its own share.
  const part = { choice: 0, shadow: old ? 1 : 0, risk: 0, after: 0 }, share = { choice: 0.15, shadow: 0.3, risk: 0.25, after: 0.3 };
  const tick = (k, v) => { part[k] = v; onProgress(Object.keys(part).reduce((t, x) => t + share[x] * Math.min(1, part[x]), 0)); };
  const each = (k, list, f) => { let n = 0; return Promise.all(list.map(async (x, i) => { const r = await f(x, i); tick(k, ++n / list.length); return r; })); };
  const choices = each('choice', jobs, async j => {
    const p = await ai.probs(j.obs, j.legal, 2);
    const top = p.map((v, i) => [j.legal[i], v]).sort((a, b) => b[1] - a[1]);
    return { k: j.k, a: j.act, p: r3(p[j.legal.indexOf(j.act)]), t: top.slice(0, 5).map(([a, v]) => [a, r3(v)]) };
  });
  // Shadow game: all four seats are kdens, so the result is fixed by the walls alone.
  const play = async () => {
    const h = new Hand(rules, { quan: rec.quan, walls: unpackWalls(rec.walls) });
    let n = 0;
    while (h.phase !== 'end') {
      const who = h.deciders(), a = await Promise.all(who.map(p => ai.choose(h.obs[p], h.options[p], 2)));
      h.step(Object.fromEntries(who.map((p, i) => [p, a[i]])));
      tick('shadow', ++n / 75);
    }
    tick('shadow', 1);
    return { moves: h.moves, result: h.result };
  };
  const estimates = async d => {
    try { await estimate(d); return AN_V; } catch (e) {                        // keep the rest; tried again next time
      console.warn(e); return 1;
    }
  };
  const estimate = async d => {
    // For each discard worth comparing (kdens' five favourites and yours): the table just after it.
    const next = new Map(d.map((x, i) => [x.k, jobs[i].own && [...new Set([x.a, ...x.t.map(y => y[0])])].filter(a => a >= A.PLAY && a < A.CHI).map(a => a - A.PLAY)]));
    // And for each other choice: the points of a win, the table after letting the tile go, or the hand after taking it.
    const other = new Map(d.map(x => [x.k, new Set([x.a, ...x.t.map(y => y[0])])])), me = rec.seat;
    const look = (h, a) => {
      const kind = decode(a).k;
      if (kind === 'hu') return { a, sure: h.phase === 'self' ? 3 * (8 + h.fan.total) : 24 + h.fans[me].total };
      if (kind === 'pass') return { a, obs: h.obs[me].slice(), situ: situation(rules, h, me, -1) };
      if (isKong(a)) return { a, draws: kongDraws(h, me, a), rob: kind === 'bugang' ? decode(a).tile : null };
      const f = h.fork();
      f.step(Object.fromEntries(f.deciders().map(p => [p, p === me ? a : A.PASS])));
      return { a, f };
    };
    let k = 0;
    replay(rules, rec, h => { const s = other.get(k); if (s && outcome) other.set(k, [...s].filter(a => a < A.PLAY || a >= A.CHI).map(a => look(h, a))); const l = next.get(k); if (l && outcome) next.set(k, l.map(t => ({ t, obs: viewAfter(h, rec.seat, t), situ: situation(rules, h, rec.seat, t) }))); k++; });
    const after = async (obs, situ, kind) => outcome.of((await ai.logits(obs, 2, true)).hidden, situ, 0, KIND[kind]), r1 = x => Math.round(x * 10) / 10;
    // [chance of winning, expected score] once kdens has made its next choice from `legal`
    const go = async (f, legal, kind) => {
      const a = await ai.choose(f.obs[me], legal, 2), t = a - A.PLAY;
      if (a === A.HU) return [1, 3 * (8 + f.fan.total)];
      const [[q], o] = await Promise.all([risk.of(f.obs[me], [t]), after(viewAfter(f, me, t), situation(rules, f, me, t), kind)]);
      return [(1 - q) * o.p[0], (1 - q) * o.score + q * outcome.loss];
    };
    const choice = async (j, c) => {
      let w = 1, e = c.sure, q = null;
      if (c.f) [w, e] = await go(c.f, c.f.options[me], decode(c.a).k);
      else if (c.draws) {                                                      // the average over every tile that may come
        const all = await Promise.all(c.draws.map(x => go(x.f, afterKong(x.f), decode(c.a).k)));
        q = c.rob == null ? 0 : robbed((await risk.of(j.obs, [c.rob]))[0]);    // only an added kong can be robbed
        let n = 0; w = e = 0;
        all.forEach(([p, s], i) => { const m = c.draws[i].n; n += m; w += m * p; e += m * s; });
        w = (1 - q) * w / n; e = (1 - q) * e / n + q * outcome.loss;
      } else if (c.obs) { const o = await after(c.obs, c.situ, 'pass'); w = o.p[0]; e = o.score; }
      return { a: c.a, w: r3(w), e: r1(e), q };
    };
    const made = await each('after', jobs, async j => {
      const x = {};
      const rest = outcome && Promise.all(other.get(j.k).map(c => choice(j, c)));
      const own = j.own && (async () => {
        const tiles = j.legal.filter(a => a >= A.PLAY && a < A.CHI).map(a => a - A.PLAY), cut = outcome ? next.get(j.k) : [];
        const [r, l, os] = await Promise.all([risk.of(j.obs, tiles), ai.logits(j.obs, 2), Promise.all(cut.map(c => ai.logits(c.obs, 2, true)))]);
        x.r = tiles.flatMap((t, i) => [t, r4(r[i])]);
        tick('risk', part.risk + 1 / Math.max(1, jobs.filter(y => y.own).length));
        if (!outcome) return;
        const best = Math.max(...tiles.map(t => l[0][A.PLAY + t]));
        x.w = []; x.e = [];
        cut.forEach((c, i) => {                                                // you win only if the discard passes first
          const q = riskOf(x, c.t), o = outcome.of(os[i].hidden, c.situ, l[0][A.PLAY + c.t] - best);
          x.w.push(c.t, r3((1 - q) * o.p[0])); x.e.push(c.t, r1((1 - q) * o.score + q * outcome.loss));
        });
      })();
      const [cs] = await Promise.all([rest, own]);
      if (outcome) { x.c = cs.flatMap(c => [c.a, c.w, c.e]); const k = cs.filter(c => c.q != null); if (k.length) x.q = k.flatMap(c => [c.a, r4(c.q)]); }
      return x;
    });
    d.forEach((x, i) => Object.assign(x, made[i]));
  };
  const [d, shadow, v] = await Promise.all([choices, old ?? play(), choices.then(estimates)]);
  return v === AN_V ? withCalls(rules, calls, rec, { v: 5, d, shadow }) : { v, d, shadow };
}
/** Adds to every discard decision who would take each tile: m = [tile, 7 chances (see calls.js), tile, ...]. */
function withCalls(rules, calls, rec, an) {
  if (!calls) return an;
  const d = an.d.map(x => ({ ...x })), at = new Map(d.map(x => [x.k, x]));
  let k = 0;
  replay(rules, rec, h => {
    const x = at.get(k++);
    if (!x || h.phase !== 'self' || h.turn !== rec.seat) return;
    const tiles = h.options[rec.seat].filter(a => a >= A.PLAY && a < A.CHI).map(a => a - A.PLAY);
    x.m = calls.of(h, rec.seat, tiles).flatMap((p, i) => [tiles[i], ...p.map(r3)]);
  });
  return { ...an, v: AN_V, d };
}
const lookup = (l, t) => { if (l) for (let i = 0; i < l.length; i += 2) if (l[i] === t) return l[i + 1]; return null; };
/** Chance that discarding `t` at decision `x` is won on, or null when it was not estimated. */
export const riskOf = (x, t) => lookup(x.r, t);
/** Chance that kong `a` is robbed, or null. */
export const robOf = (x, a) => lookup(x.q, a);
/** Chance of winning the hand if `t` is discarded at decision `x`, or null. */
export const winOf = (x, t) => lookup(x.w, t);
/** [chance of winning, expected score] for a choice that is not a discard, or null. */
export function choiceOf(x, a) { for (let i = 0; i < (x.c?.length ?? 0); i += 3) if (x.c[i] === a) return [x.c[i + 1], x.c[i + 2]]; return null; }
/** The 7 chances that discard `t` is called (see calls.js), or null. */
export function callsOf(x, t) { for (let i = 0; i < (x?.m?.length ?? 0); i += 8) if (x.m[i] === t) return x.m.slice(i + 1, i + 8); return null; }
/** Expected score of the hand if `t` is discarded at decision `x`, or null. */
export const scoreOf = (x, t) => lookup(x.e, t);

/**
 * The small networks rate what kdens does not want a little too highly: forced and played out to the end, such choices did worse than they
 * said. So the chance of a win is lowered, on the logit scale, by TILT.k * tanh(log odds with kdens against its favourite); the test is in
 * README. Applied when a review is read, so reviews made earlier get it too. sure: standard error of k.
 */
export const TILT = { k: 0.19, sure: 0.09 };
const LOST = -10.5;                                                            // mean score of a hand that is not won
export const tiltOf = (p, best) => Math.tanh(Math.log((best + 1e-4) / (p + 1e-4)));
/** [chance of winning, expected score] of choice `a` at decision `x`, corrected; nulls when not estimated. */
export function valueOf(x, a) {
  const r = a >= A.PLAY && a < A.CHI ? [winOf(x, a - A.PLAY), scoreOf(x, a - A.PLAY)] : choiceOf(x, a) ?? [null, null], [w, e] = r;
  const k = TILT.k * tiltOf(x.t.find(t => t[0] === a)?.[1] ?? (a === x.a ? x.p : 0), x.t[0][1]);
  if (e == null || w == null || !(k > 0) || w <= 0.001 || w >= 0.999) return r;
  const v = w / (w + (1 - w) * Math.exp(k)), size = Math.max(20, Math.min(80, (e - (1 - w) * LOST) / w));
  return [v, e + (v - w) * (size - LOST)];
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
