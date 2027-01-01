// Review of a finished hand: kdens' opinion on every decision, how the hand is likely to end, how dangerous each
// discard is, and the same walls played by kdens in your seat.
import { Hand, replay, unpackWalls, A, decode } from './engine.js?v=fff3ce38';
import { outlook } from './outlook.js?v=fff3ce38';
import { features } from './calls.js?v=fff3ce38';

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
const isKong = a => /gang/.test(decode(a).k);
/** Winning, or the discards: what is weighed after a kong. */
export const afterKong = f => f.options[f.turn].filter(a => a === A.HU || (a >= A.PLAY && a < A.CHI));

export const AN_V = 7;
/** Nothing left to compute. */
export const complete = an => (an?.v ?? 0) >= AN_V;
/** Lets waiting messages in. (A timer would add 4 ms of nothing each time.) */
const line = [], pipe = globalThis.setImmediate ? null : new MessageChannel(); if (pipe) pipe.port1.onmessage = () => line.shift()();
const pause = () => new Promise(ok => { if (pipe) { line.push(ok); pipe.port2.postMessage(0); } else setImmediate(ok); });
/** tools: {rules, ai, models}. A review made by an older version is completed, not repeated: kdens' opinions and its own game stay.
 *  onPart(d): kdens' opinions are there; onPart(null, i, x): numbers for decision i. */
export async function analyze({ rules, ai, models }, rec, onProgress = () => {}, onPart = () => {}) {
  const jobs = [], me = rec.seat;
  replay(rules, rec, (h, c) => {
    const legal = h.options[me];
    if (legal.length > 1) jobs.push({ obs: h.obs[me].slice(), legal: legal.slice(), act: c[me], k: h.stepNo ?? 0, own: h.phase === 'self' });
    h.stepNo = (h.stepNo ?? 0) + 1;
  });
  const old = rec.an?.shadow, same = rec.an?.v >= 5 && rec.an.d.length === jobs.length ? rec.an : null;
  if (same && !models) return same;
  // The three parts run side by side; each network works through its own share.
  const part = { choice: same ? 1 : 0, shadow: old ? 1 : 0, after: 0 }, share = same || old ? { choice: 0.2, shadow: 0, after: 0.8 } : { choice: 0.2, shadow: 0.45, after: 0.35 };
  const tick = (k, v) => { part[k] = v; onProgress(Object.keys(part).reduce((t, x) => t + share[x] * Math.min(1, part[x]), 0)); };
  const each = (k, list, f) => { let n = 0; return Promise.all(list.map(async (x, i) => { const r = await f(x, i); tick(k, ++n / list.length); return r; })); };
  const choices = same ? Promise.resolve(same.d.map(({ k, a, p, t }) => ({ k, a, p, t }))) : each('choice', jobs, async j => {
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
    if (!models) return 1;
    try { await estimate(d); return AN_V; } catch (e) {                        // keep the rest; tried again next time
      console.warn(e); return 1;
    }
  };
  // The numbers the small networks need are worked out here, a little at a time so that whoever runs this hears its messages.
  let since = performance.now();
  const turn = async () => {
    await ai.free?.();
    if (performance.now() - since > 8) { await pause(); since = performance.now(); }
  };
  const estimate = async d => {
    const states = new Map(d.map(x => [x.k, null])), r1 = x => Math.round(x * 10) / 10;
    let k = 0;
    replay(rules, rec, h => { if (states.has(k)) states.set(k, h.fork()); k++; });
    /** How the hand goes on after discarding `t` (-1: after letting a discard go). */
    const after = async (h, t, kind) => {
      await turn();
      const hand = h.hands[me].slice(); if (t >= 0) hand.splice(hand.indexOf(t), 1);
      return models.outcome([...outlook(rules, h, me, hand), ...situation(rules, h, me, t)], KIND[kind]);
    };
    const danger = async (h, tiles) => { await turn(); const rows = features(h, me, tiles); return { rows, q: models.danger(rows) }; };
    // [chance of winning, expected score] once kdens has made its next choice from `legal`
    const go = async (f, legal, kind) => {
      const a = await ai.choose(f.obs[me], legal, 2), t = a - A.PLAY;
      if (a === A.HU) return [1, 3 * (8 + f.fan.total)];
      const [{ q: [q] }, o] = await Promise.all([danger(f, [t]), after(f, t, kind)]);
      return [(1 - q) * o.p[0], (1 - q) * o.score + q * models.loss];
    };
    // For each choice that is not a discard: the points of a win, the table after letting the tile go, or the hand after taking it.
    const choice = async (h, a) => {
      const { k: kind, tile } = decode(a);
      let w = 1, e, q = null;
      if (kind === 'hu') e = h.phase === 'self' ? 3 * (8 + h.fan.total) : 24 + h.fans[me].total;
      else if (kind === 'pass') { const o = await after(h, -1, 'pass'); w = o.p[0]; e = o.score; }
      else if (isKong(a)) {                                                    // the average over every tile that may come
        await turn();
        const draws = kongDraws(h, me, a), all = await Promise.all(draws.map(x => go(x.f, afterKong(x.f), kind)));
        q = kind === 'bugang' ? models.robbed((await danger(h, [tile])).q[0]) : 0;    // only an added kong can be robbed
        let n = 0; w = e = 0;
        all.forEach(([p, s], i) => { const m = draws[i].n; n += m; w += m * p; e += m * s; });
        w = (1 - q) * w / n; e = (1 - q) * e / n + q * models.loss;
      } else {
        const f = h.fork();
        f.step(Object.fromEntries(f.deciders().map(p => [p, p === me ? a : A.PASS])));
        [w, e] = await go(f, f.options[me], kind);
      }
      return { a, w: r3(w), e: r1(e), q };
    };
    const made = await each('after', d, async (y, i) => {
      const x = {}, h = states.get(y.k), j = jobs[i], picks = [...new Set([y.a, ...y.t.map(z => z[0])])], cut = a => a >= A.PLAY && a < A.CHI;
      const own = j.own && (async () => {
        // every discard: is it won on, who takes it; kdens' five favourites and yours: how the hand goes on if it passes
        const tiles = j.legal.filter(cut).map(a => a - A.PLAY), list = picks.filter(cut).map(a => a - A.PLAY);
        const [{ rows, q }, os] = await Promise.all([danger(h, tiles), Promise.all(list.map(t => after(h, t, 'play')))]);
        x.r = tiles.flatMap((t, n) => [t, r4(q[n])]); x.w = []; x.e = [];
        list.forEach((t, n) => { const p = riskOf(x, t); x.w.push(t, r3((1 - p) * os[n].p[0])); x.e.push(t, r1((1 - p) * os[n].score + p * models.loss)); });
        x.m = models.calls(rows, h, me, tiles).flatMap((p, n) => [tiles[n], ...p.map(r3)]);
        onPart(null, i, { ...x });
      })();
      const [cs] = await Promise.all([Promise.all(picks.filter(a => !cut(a)).map(a => choice(h, a))), own]);
      x.c = cs.flatMap(c => [c.a, c.w, c.e]);
      const kongs = cs.filter(c => c.q != null); if (kongs.length) x.q = kongs.flatMap(c => [c.a, r4(c.q)]);
      onPart(null, i, x); return x;
    });
    d.forEach((x, i) => Object.assign(x, made[i]));
  };
  const [d, shadow, v] = await Promise.all([choices, old ?? play(), choices.then(d => { if (!same) onPart(d.map(x => ({ ...x }))); return estimates(d); })]);
  return v === 1 && same ? same : { v, d, shadow };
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
 * Do the estimates rate what kdens does not want too highly? The chance of a win is lowered, on the logit scale, by TILT.k * tanh(log odds with
 * kdens against its favourite). Fitted with everything else on hands played out from a forced choice (tools/train_estimates.py): next to nothing
 * is left for the present networks. sure: the standard error of k, which the sums over many choices carry along.
 */
export const TILT = { k: 0.01, sure: 0.07 };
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
