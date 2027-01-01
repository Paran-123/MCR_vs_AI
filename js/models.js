// The small networks behind the review's estimates (web/estimates.bin, made by tools/train_estimates.py): is a discard won on, who takes it, how
// the hand ends, how many copies of a wait are still in the walls. They see what the player sees; each is the mean of five networks with two hidden layers and a straight line.
import { unseen } from './analysis.js?v=ff008eb6';

class Mean {
  constructor(buf, at) {
    const [K, I, H, G, O, E] = new Float32Array(buf, at, 6), f32 = n => { const a = new Float32Array(buf, at, n); at += 4 * n; return a; };
    at += 24; this.extra = Array.from(f32(E)); this.mu = f32(I); this.sc = f32(I); this.I = I; this.O = O;
    const half = h => { const e = h >> 10 & 31, m = h & 1023; return (h >> 15 ? -1 : 1) * (e ? (1 + m / 1024) * 2 ** (e - 15) : m * 2 ** -24); };
    const sizes = [I * H, H, H * G, G, G * O, O, I * O], n = sizes.reduce((a, b) => a + b), w = Float32Array.from(new Uint16Array(buf, at, n * K), half);
    this.nets = Array.from({ length: K }, (_, k) => { let p = k * n; return sizes.map(l => w.subarray(p, p += l)); });
    this.end = at + 2 * n * K + (n * K % 2) * 2;
  }
  run(row) {
    const { I, O, mu, sc, nets } = this, out = new Float64Array(O), K = nets.length, on = [], x = new Float64Array(I);
    for (let i = 0; i < I; i++) if ((x[i] = (row[i] - mu[i]) * sc[i])) on.push(i);
    const through = (from, W, b) => { const y = Float64Array.from(b), n = b.length; for (let i = 0; i < from.length; i++) { const v = from[i]; if (v > 0) for (let k = 0, j = i * n; k < n; k++) y[k] += v * W[j + k]; } return y; };
    for (const [A, a, B, b, C, c, L] of nets) {
      const h = Float64Array.from(a), n = a.length;
      for (const i of on) { const v = x[i]; for (let k = 0, j = i * n; k < n; k++) h[k] += v * A[j + k]; for (let o = 0; o < O; o++) out[o] += v * L[i * O + o] / K; }
      const z = through(through(h, B, b), C, c); for (let o = 0; o < O; o++) out[o] += z[o] / K;
    }
    return out;
  }
}

export class Models {
  constructor(buf) {
    this.risky = new Mean(buf, 0); this.taken = new Mean(buf, this.risky.end); this.ends = new Mean(buf, this.taken.end); this.left = new Mean(buf, this.ends.end);
    this.rob = this.risky.extra[0]; this.loss = this.ends.extra[0];
  }
  /** Chance that each tile is won on if it is discarded now. rows: features() of the tiles. */
  danger(rows) { const [, a, b] = this.risky.extra; return rows.map(f => 1 / (1 + Math.exp(-(a + b * this.risky.run(f)[0])))); }
  /** For unseen tiles: the share of their copies that is in the walls, not in another hand. wall, held: tiles in all walls and in the other three hands. */
  inWalls(rows, wall, held) { return rows.map(f => wall / (wall + held * Math.exp(-this.left.run(f)[0]))); }
  /** Chance that an added kong is robbed, from the chance that the same tile is won on as a discard (odds ratio fitted on real added kongs). */
  robbed(p) { return this.rob * p / (1 - p + this.rob * p); }
  /** For each tile: chances of 吃 碰 槓 by the next seat, 碰 槓 across, 碰 槓 by the previous one. */
  calls(rows, h, me, tiles) {
    const [chi, peng, ...rest] = this.taken.extra, slope = [1, 1, chi, peng, peng, peng, peng, peng, peng], shift = [0, rest[0], rest[1], rest[2], rest[2], rest[2], rest[2], rest[2], rest[2]], level = rest.slice(3);
    return rows.map((f, j) => {
      const t = tiles[j], u = unseen(h, me, t), z = this.taken.run(f);
      const e = Array.from(z, (v, o) => { const m = level[o] - level[0]; return Math.exp(m + (v - z[0] - m) * slope[o] + shift[o]); });
      // What the rules leave out: no 吃 of honors, 碰 needs two more copies and 槓 three and a tile to draw, nothing on the last tile.
      if (t >= 27) e[2] = 0;
      for (let i = 1; i < 4; i++) { if (u < 2) e[1 + 2 * i] = 0; if (u < 3 || !h.walls[(me + i) % 4].length) e[2 + 2 * i] = 0; }
      if (h.wallLast) e.fill(0, 2);
      const s = e.reduce((a, b) => a + b);
      return e.slice(2).map(v => v / s);
    });
  }
  /**
   * How the hand ends once a discard has passed. row: outlook() and situation(); kind: what led here, see KIND in analysis.js.
   * p: chances of [you win, you deal in later, others settle it, draw]; score: the expected score.
   */
  outcome(row, kind = 0) {
    const [loss, others, base, unit, ...x] = this.ends.extra, z = Array.from(this.ends.run(row)), size = base + unit * z.pop();
    for (let i = 0; i < 4; i++) z[i] += x[i];
    z[0] += x[4 + kind];
    const m = Math.max(...z), e = z.map(v => Math.exp(v - m)), s = e.reduce((a, b) => a + b), p = e.map(v => v / s);
    return { p, score: p[0] * size + p[1] * loss + p[2] * others };
  }
}
