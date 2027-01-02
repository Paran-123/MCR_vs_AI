// What a discard looks like to the player: numbers about the tile and the other seats, for the chances that it is won on or taken (models.js).
import { unseen } from './analysis.js?v=63660737';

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

/** One row of numbers per tile, in the order tools/train_estimates.py uses. */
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
