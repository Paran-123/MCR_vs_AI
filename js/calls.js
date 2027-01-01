// Who would take a discard: chances of 吃 / 碰 / 槓 for each other seat, from what the player can see. Made by tools/train_calls.py.
import { unseen } from './analysis.js?v=602d2766';

/** What the table tells beyond tiles and melds: tiles a seat let go since its hand last changed, and how it has been discarding. */
function habits(h, me) {
  const n = [0, 0, 0, 0], any = [0, 1, 2, 3].map(() => new Uint8Array(34)), up = new Uint8Array(34), streak = [0, 0, 0, 0], cut = [-1, -1, -1, -1], next = (me + 1) % 4;
  h.log.forEach((e, i) => {
    if (e.k === 'draw') return;
    if (e.k !== 'play') { any[e.p].fill(0); streak[e.p] = 0; if (e.p === next) up.fill(0); return; }
    if (h.rivers[e.p][n[e.p]++].tsumogiri) streak[e.p]++;
    else { streak[e.p] = 0; cut[e.p] = e.tile; any[e.p].fill(0); if (e.p === next) up.fill(0); }
    const c = h.log[i + 1];
    if (c && (c.k === 'peng' || c.k === 'gang') && c.p !== e.p) return;       // taken: nobody else was heard
    for (let q = 0; q < 4; q++) if (q !== e.p) any[q][e.tile] = 1;
    if (e.p === me) up[e.tile] = 1;
  });
  return { any, up, streak, cut };
}

/** One row of numbers per tile, in the order tools/train_calls.py uses. */
export function features(h, me, tiles) {
  const count = list => { const c = new Array(34).fill(0); for (const t of list) c[t]++; return c; };
  const suits = c => [0, 1, 2, 3].map(s => c.slice(s * 9, s === 3 ? 34 : s * 9 + 9).reduce((a, b) => a + b, 0));
  const left = Array.from({ length: 34 }, (_, t) => unseen(h, me, t)), hand = count(h.hands[me]), H = habits(h, me), round = 27 + h.quan;
  const seat = [0, 1, 2, 3].map(i => {
    const q = (me + i) % 4, river = count(h.rivers[q].map(d => d.tile));
    const melds = count(h.packs[q].flatMap(k => k.hidden && i ? [] : k.t === 1 ? [k.tile - 1, k.tile, k.tile + 1] : new Array(k.t + 1).fill(k.tile)));
    return { q, river, melds, rs: suits(river), ms: suits(melds), n: h.rivers[q].length };
  });
  const turn = h.rivers[me].length / 20;
  return tiles.map(t => {
    const honor = t >= 27, r = honor ? -1 : t % 9, s = honor ? 3 : Math.floor(t / 9), u = left[t], f = [];
    const at = (a, d) => d === 0 ? a[t] : !honor && r + d >= 0 && r + d <= 8 ? a[t + d] : 0;
    for (let k = 0; k < 4; k++) f.push(+(u === k));
    for (const d of [-2, -1, 1, 2]) f.push(at(left, d) / 4);
    for (const d of [-2, -1, 0, 1, 2]) f.push(at(hand, d) / 4);
    f.push(+honor, +(t >= 31));
    for (let k = 0; k < 9; k++) f.push(+(r === k));
    const run = [[-2, -1], [-1, 1], [1, 2]].map(([a, b]) => !honor && r + a >= 0 && r + b <= 8 ? at(left, a) * at(left, b) / 16 : 0);
    f.push(...run, run[0] + run[1] + run[2], turn, turn * turn, +(round === t));
    for (let i = 1; i < 4; i++) {
      const { q, river, melds, rs, ms, n } = seat[i], m = Math.floor(ms.reduce((a, b) => a + b, 0) / 3), own = ms[s] / 3, sorted = rs.slice(0, 3).sort((a, b) => a - b);
      for (const d of [-3, -2, 2, 3]) f.push(at(river, d));
      f.push(rs[3] / 8, rs[3] / (n + 1), (n - rs[s] - (honor ? 0 : rs[3])) / 16);
      for (const d of [-2, -1, 1, 2]) f.push(at(melds, d) / 3);
      f.push(sorted[0] / 6, (sorted[2] - sorted[0]) / 6, +(!honor && rs[s] === sorted[0]), +(round === t) * u / 4);
      for (const d of [-1, 0, 1]) f.push(at(river, d));
      f.push(rs[s] / 8, rs[s] / (n + 1), n / 20);
      for (let k = 0; k < 5; k++) f.push(+(m === k));
      f.push(own / 4, (m - own) / 4, ms[3] / 12, +(own > 0) * u / 4, +(m > 0 && m === own), +(27 + q === t), +(27 + q === t) * u / 4, +(melds[t] > 0));
    }
    f.push(seat[0].river[t], seat[0].n / 20, H.up[t]);
    for (let i = 1; i < 4; i++) {
      const { q } = seat[i], l = H.cut[q], d = l >= 0 && l < 27 && !honor && Math.floor(l / 9) === s ? Math.abs(l - t) : 9;
      f.push(H.any[q][t], Math.min(H.streak[q], 8) / 8, +(l < 0), +(d === 0), +(d === 1), +(d === 2));
    }
    return f;
  });
}

export const CALLS = 7;   // next seat 吃 碰 槓, across 碰 槓, previous 碰 槓
export class Calls {
  constructor(buf) {
    const [K, H, I, ...c] = new Float32Array(buf, 0, 8), f32 = (at, n) => new Float32Array(buf, at * 4, n);
    this.H = H; this.I = I; this.slope = [1, 1, c[0], c[1], c[1], c[1], c[1], c[1], c[1]]; this.shift = [0, c[2], c[3], c[4], c[4], c[4], c[4], c[4], c[4]];
    this.level = f32(8, 9); this.mu = f32(17, I); this.sc = f32(17 + I, I);
    const half = h => { const e = h >> 10 & 31, m = h & 1023; return (h >> 15 ? -1 : 1) * (e ? (1 + m / 1024) * 2 ** (e - 15) : m * 2 ** -24); };
    const w = Float32Array.from(new Uint16Array(buf, (17 + 2 * I) * 4), half), n = I * H + H + H * 9 + 9 + I * 9;
    this.nets = Array.from({ length: K }, (_, k) => { let p = k * n; return [I * H, H, H * 9, 9, I * 9].map(l => w.subarray(p, p += l)); });
  }
  /** For each tile: chances of the seven calls in the order of CALLS. */
  of(h, me, tiles) {
    const { H, I, nets, mu, sc, level, slope, shift } = this, K = nets.length;
    return features(h, me, tiles).map((f, j) => {
      const t = tiles[j], u = unseen(h, me, t), z = new Float64Array(9), x = f.map((v, i) => (v - mu[i]) * sc[i]);
      for (const [W, b, V, c, L] of nets) {
        const a = Float64Array.from(b);
        for (let i = 0; i < I; i++) if (x[i]) { for (let k = 0; k < H; k++) a[k] += x[i] * W[i * H + k]; for (let o = 0; o < 9; o++) z[o] += x[i] * L[i * 9 + o] / K; }
        for (let o = 0; o < 9; o++) z[o] += c[o] / K;
        for (let k = 0; k < H; k++) if (a[k] > 0) for (let o = 0; o < 9; o++) z[o] += a[k] * V[k * 9 + o] / K;
      }
      const e = Array.from(z, (v, o) => { const m = level[o] - level[0]; return Math.exp(m + (v - z[0] - m) * slope[o] + shift[o]); });
      // What the rules leave out: no 吃 of honors, 碰 needs two more copies and 槓 three and a tile to draw, nothing on the last tile.
      if (t >= 27) e[2] = 0;
      for (let i = 1; i < 4; i++) { if (u < 2) e[1 + 2 * i] = 0; if (u < 3 || !h.walls[(me + i) % 4].length) e[2 + 2 * i] = 0; }
      if (h.wallLast) e.fill(0, 2);
      const s = e.reduce((a, b) => a + b);
      return e.slice(2).map(v => v / s);
    });
  }
}
