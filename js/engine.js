// MCR (国標麻雀) engine in the IJCAI / Botzone duplicate format, plus the exact observation kdens was built on.
// Tiles are 0-33: 0-8 萬(W) 9-17 索(T) 18-26 筒(B) 27-30 東南西北(F) 31-33 中發白(J).
// Actions are kdens' own 235 ids, so a legal-move list doubles as the network mask.
export const A = { PASS: 0, HU: 1, PLAY: 2, CHI: 36, PENG: 99, GANG: 133, ANGANG: 167, BUGANG: 201, END: 235 };
export const NAMES = [];
for (const [s, n] of [['W', 9], ['T', 9], ['B', 9], ['F', 4], ['J', 3]]) for (let i = 1; i <= n; i++) NAMES.push(s + i);
export const IDX = Object.fromEntries(NAMES.map((n, i) => [n, i]));

/** Splits an action id into its kind and tile. For chi: `tile` is the middle tile, `take` the claimed one. */
export function decode(a) {
  if (a === 0) return { k: 'pass' };
  if (a === 1) return { k: 'hu' };
  if (a < A.CHI) return { k: 'play', tile: a - A.PLAY };
  if (a < A.PENG) {
    const t = a - A.CHI, m = Math.floor(t / 3), mid = Math.floor(m / 7) * 9 + (m % 7) + 1, off = t % 3;
    return { k: 'chi', tile: mid, take: mid - 1 + off, off };
  }
  if (a < A.GANG) return { k: 'peng', tile: a - A.PENG };
  if (a < A.ANGANG) return { k: 'gang', tile: a - A.GANG };
  if (a < A.BUGANG) return { k: 'angang', tile: a - A.ANGANG };
  return { k: 'bugang', tile: a - A.BUGANG };
}

/** Fan and shanten calculator on top of mcr.wasm. */
export class Rules {
  known = new Map();
  constructor(instance) {
    this.x = instance.exports;
    this.io = this.x.io_ptr(); this.fp = this.x.fan_ptr(); this.up = this.x.useful_ptr();
  }
  static async load(bytes) {
    const { instance } = await WebAssembly.instantiate(bytes, {});
    instance.exports._initialize();
    return new Rules(instance);
  }
  /** Returns {total, list:[[fanId, count]...]}; total <= 0 when the hand does not win. */
  fan(packs, hand, win, { self = false, last = false, kong = false, wallLast = false, quan = 0, seat = 0 }) {
    const io = new Int32Array(this.x.memory.buffer, this.io, 64);
    io[0] = packs.length;
    packs.forEach((p, i) => { io[1 + i * 3] = p.t; io[2 + i * 3] = p.tile; io[3 + i * 3] = p.offer; });
    io[13] = hand.length;
    hand.forEach((t, i) => { io[14 + i] = t; });
    io[27] = win;
    io[28] = (self ? 1 : 0) | (last ? 2 : 0) | (kong ? 4 : 0) | (wallLast ? 8 : 0);
    io[29] = quan; io[30] = seat;
    const total = this.x.fan(), list = [];
    if (total > 0) {
      const f = new Uint16Array(this.x.memory.buffer, this.fp, 90);
      for (let i = 1; i < 83; i++) if (f[i]) list.push([i, f[i]]);
    }
    return { total, list };
  }
  /** Shanten of 13/10/7/4/1 standing tiles (0 = ready) and the tiles that improve it. */
  /** The same hands come up again and again in an analysis, so answers are kept (do not change what is returned). */
  shanten(hand) {
    const key = String.fromCharCode(...hand.slice().sort((a, b) => a - b)), old = this.known.get(key);
    if (old) return old;
    const io = new Int32Array(this.x.memory.buffer, this.io, 64);
    io[13] = hand.length;
    hand.forEach((t, i) => { io[14 + i] = t; });
    const n = this.x.shanten(), u = new Uint8Array(this.x.memory.buffer, this.up, 34), useful = [];
    for (let i = 0; i < 34; i++) if (u[i]) useful.push(i);
    const out = { n, useful };
    if (this.known.size > 50000) this.known.clear();
    this.known.set(key, out);
    return out;
  }
  /** The waits of a hand that is ready, otherwise null: shanten() === 0 and its useful tiles, but much faster. */
  waits(hand) {
    const io = new Int32Array(this.x.memory.buffer, this.io, 64), out = [];
    io[13] = hand.length; hand.forEach((t, i) => { io[14 + i] = t; });
    if (!this.x.ready()) return null;
    const u = new Uint8Array(this.x.memory.buffer, this.up, 34);
    for (let i = 0; i < 34; i++) if (u[i]) out.push(i);
    return out;
  }
}

/** A shuffled set of four private 34-tile walls (tiles are drawn from the end). */
export function dealWalls(rnd = cryptoInt) {
  const w = [];
  for (let t = 0; t < 34; t++) w.push(t, t, t, t);
  for (let i = 135; i > 0; i--) { const j = rnd(i + 1); [w[i], w[j]] = [w[j], w[i]]; }
  return [0, 1, 2, 3].map(p => w.slice(p * 34, p * 34 + 34));
}
export function cryptoInt(n) {
  const b = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(b); while (b[0] >= lim);
  return b[0] % n;
}

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefgh';
export const packWalls = walls => walls.map(w => w.map(t => CHARS[t]).join('')).join('');
export const unpackWalls = s => [0, 1, 2, 3].map(p => [...s.slice(p * 34, p * 34 + 34)].map(c => CHARS.indexOf(c)));

const count = (h, t) => { let n = 0; for (const x of h) if (x === t) n++; return n; };
const drop = (h, t, n = 1) => { while (n--) { const i = h.indexOf(t); if (i < 0) throw new Error('tile not in hand: ' + NAMES[t]); h.splice(i, 1); } };

/**
 * One hand. Seat = seat wind (0 = dealer / East).
 * phase 'self'  : `turn` picks from options[turn]
 * phase 'claim' : the others answer a discard;  'rob': the others answer an added kong
 * phase 'end'   : see result
 */
export class Hand {
  constructor(rules, { quan, walls }) {
    this.rules = rules; this.quan = quan;
    this.walls = walls.map(w => w.slice());
    this.hands = [[], [], [], []];
    this.packs = [[], [], [], []];     // {t, tile, offer, from, take, hidden}
    this.rivers = [[], [], [], []];    // {tile, tsumogiri, taken}
    this.shown = new Array(34).fill(0);
    this.moves = [];                   // every choice in order; with the walls this is the whole game record
    this.log = [];
    this.obs = [0, 1, 2, 3].map(p => {
      const o = new Uint8Array(38 * 36);
      o[27 + p] = 1; o[36 + 27 + quan] = 1;
      return o;
    });
    this.kong = false; this.wallLast = false; this.result = null; this.drawn = null;
    for (let p = 0; p < 4; p++) {
      for (let i = 0; i < 13; i++) this.hands[p].push(this.walls[p].pop());
      this.see(p);
    }
    this.draw(0);
  }

  /** kdens' observation is refreshed only when that player's own hand changes; between those moments it is stale
   *  by design (the network was trained and deployed that way), so the refresh points matter. */
  see(p) { this.look(p, this.obs[p], this.hands[p]); }
  /** A copy to try things on. */
  fork() { const { rules, ...rest } = this; return Object.assign(Object.create(Hand.prototype), structuredClone(rest), { rules }); }
  look(p, o, hand) {
    o.fill(0, 72);
    const plane = (base, tiles) => {
      const c = new Uint8Array(34);
      for (const t of tiles) o[(base + c[t]++) * 36 + t] = 1;
    };
    plane(2, hand);
    for (let i = 0; i < 4; i++) {
      const q = (p + i) % 4;
      const river = this.rivers[q].map(d => d.tile);
      plane(6 + 4 * i, river);
      const m = [];
      for (const k of this.packs[q]) {
        if (k.hidden && i) continue;
        if (k.t === 1) m.push(k.tile, k.tile - 1, k.tile + 1);
        else for (let j = 0; j <= k.t; j++) m.push(k.tile);
      }
      plane(22 + 4 * i, m);
    }
  }

  winFan(p, tile, self) {
    const hand = self ? this.hands[p].slice(0, -1) : this.hands[p];
    return this.rules.fan(this.packs[p], hand, tile, {
      self, last: this.shown[tile] === (self ? 3 : 4), kong: this.kong, wallLast: this.wallLast, quan: this.quan, seat: p,
    });
  }

  draw(p) {
    if (!this.walls[p].length) return this.finish({ type: 'draw', scores: [0, 0, 0, 0] });
    const tile = this.walls[p].pop(), h = this.hands[p];
    this.wallLast = this.walls[(p + 1) % 4].length === 0;
    h.push(tile);
    this.see(p);
    this.turn = p; this.drawn = tile; this.phase = 'self';
    this.log.push({ k: 'draw', p, tile });
    const o = [];
    this.fan = this.winFan(p, tile, true);
    if (this.fan.total >= 8) o.push(A.HU);
    this.kong = false;
    this.playOptions(p, o);
    if (!this.wallLast && this.walls[p].length) {
      for (const t of new Set(h)) if (count(h, t) === 4) o.push(A.ANGANG + t);
      for (const k of this.packs[p]) if (k.t === 2 && h.includes(k.tile)) o.push(A.BUGANG + k.tile);
    }
    this.options = [[], [], [], []];
    this.options[p] = o;
  }

  playOptions(p, o) { for (const t of [...new Set(this.hands[p])].sort((a, b) => a - b)) o.push(A.PLAY + t); }

  claims(from, tile, rob) {
    this.options = [[], [], [], []]; this.fans = [];
    for (let i = 1; i < 4; i++) {
      const q = (from + i) % 4, h = this.hands[q], o = [];
      const f = this.winFan(q, tile, false);
      if (f.total >= 8) { o.push(A.HU); this.fans[q] = f; }
      if (!rob && !this.wallLast) {
        const n = count(h, tile);
        if (n >= 2) o.push(A.PENG + tile);
        if (n === 3 && this.walls[q].length) o.push(A.GANG + tile);
        if (i === 1 && tile < 27) {
          const s = Math.floor(tile / 9), r = tile % 9;
          for (let off = 0; off < 3; off++) {      // off: claimed tile is the low / middle / high one
            const mid = r + 1 - off;
            if (mid < 1 || mid > 7) continue;
            if ([mid - 1, mid, mid + 1].every(x => x === r || h.includes(s * 9 + x))) o.push(A.CHI + (s * 7 + mid - 1) * 3 + off);
          }
        }
      }
      if (o.length) { o.unshift(A.PASS); this.options[q] = o; }
    }
  }

  /** Seats that have something to decide now, in recording order. */
  deciders() { return [0, 1, 2, 3].filter(p => this.options[p].length); }

  /** choices: {seat: action} for every decider. */
  step(choices) {
    for (const p of this.deciders()) {
      if (!this.options[p].includes(choices[p])) throw new Error(`illegal action ${choices[p]} for seat ${p}`);
      this.moves.push(choices[p]);
    }
    if (this.phase === 'self') return this.selfAct(this.turn, choices[this.turn]);
    const from = this.turn, rob = this.phase === 'rob', order = [1, 2, 3].map(i => (from + i) % 4);
    const pick = f => order.find(q => choices[q] && f(decode(choices[q]).k));
    let q = pick(k => k === 'hu');
    this.beaten = order.filter(p => p !== q && choices[p] && decode(choices[p]).k === 'hu');   // they called the win too, but one seat was nearer
    if (q !== undefined) return this.win(q, from, this.cur, this.fans[q]);
    if (rob) { this.kong = true; return this.draw(from); }
    q = pick(k => k === 'peng' || k === 'gang') ?? pick(k => k === 'chi');
    if (q === undefined) return this.draw((from + 1) % 4);
    this.claim(q, from, decode(choices[q]));
  }

  selfAct(p, action) {
    const d = decode(action), h = this.hands[p], tile = d.tile;
    if (d.k === 'hu') return this.win(p, p, this.drawn, this.fan);
    if (d.k === 'play') {
      const tsumogiri = this.drawn === tile;
      if (tsumogiri) h.pop(); else drop(h, tile);
      this.shown[tile]++;
      this.rivers[p].push({ tile, tsumogiri });
      this.see(p);
      this.cur = tile; this.drawn = null; this.phase = 'claim';
      this.log.push({ k: 'play', p, tile });
      this.claims(p, tile, false);
      if (!this.deciders().length) this.draw((p + 1) % 4);
      return;
    }
    this.drawn = null;
    this.log.push({ k: d.k, p, tile });
    if (d.k === 'angang') {
      drop(h, tile, 4);                                      // no see(): matches the original agent
      this.packs[p].push({ t: 3, tile, offer: 0, hidden: true });
      this.kong = true;
      return this.draw(p);
    }
    const k = this.packs[p].find(k => k.t === 2 && k.tile === tile);
    k.t = 3; k.added = true;
    drop(h, tile); this.shown[tile]++;
    this.see(p);
    this.cur = tile; this.phase = 'rob'; this.kong = true;
    this.claims(p, tile, true);
    if (!this.deciders().length) this.draw(p);
    else this.kong = false;
  }

  claim(q, from, d) {
    const tile = this.cur, h = this.hands[q], rel = (4 + q - from) % 4;
    const river = this.rivers[from]; river[river.length - 1].taken = q;
    this.log.push({ k: d.k, p: q, from, tile: d.tile, take: tile });
    if (d.k === 'gang') {
      drop(h, tile, 3); this.shown[tile] += 3;
      this.packs[q].push({ t: 3, tile, offer: rel, from, take: tile });
      this.see(q); this.kong = true;
      return this.draw(q);
    }
    if (d.k === 'peng') {
      drop(h, tile, 2); this.shown[tile] += 2;
      this.packs[q].push({ t: 2, tile, offer: rel, from, take: tile });
    } else {
      for (let t = d.tile - 1; t <= d.tile + 1; t++) if (t !== tile) { drop(h, t); this.shown[t]++; }
      this.packs[q].push({ t: 1, tile: d.tile, offer: d.off + 1, from, take: tile });
    }
    this.wallLast = this.walls[(q + 1) % 4].length === 0;
    this.see(q);
    this.turn = q; this.phase = 'self';
    this.options = [[], [], [], []];
    this.playOptions(q, this.options[q]);
  }

  win(p, from, tile, fan) {
    const n = fan.total, scores = [0, 0, 0, 0];
    for (let q = 0; q < 4; q++) if (q !== p) {
      const pay = 8 + (p === from || q === from ? n : 0);
      scores[q] -= pay; scores[p] += pay;
    }
    this.finish({ type: p === from ? 'tsumo' : 'ron', winner: p, from, tile, fan: n, fans: fan.list, scores });
  }

  finish(result) {
    this.result = result; this.phase = 'end'; this.options = [[], [], [], []];
    this.log.push({ k: result.type, p: result.winner, from: result.from, tile: result.tile });
  }
}

/** Replays a record. onStep(hand, choices) sees the state before each step. */
export function replay(rules, rec, onStep) {
  const h = new Hand(rules, { quan: rec.quan, walls: unpackWalls(rec.walls) });
  for (let i = 0; h.phase !== 'end' && i < rec.moves.length;) {
    const c = {};
    for (const p of h.deciders()) c[p] = rec.moves[i++];
    onStep?.(h, c);
    h.step(c);
  }
  return h;
}
