// Tile faces (drawn as SVG once, then used as one bitmap sheet), plus Japanese names for tiles, winds and fans.
import { GLYPH } from './glyphs.js';

export const WIND = ['東', '南', '西', '北'];
export const TILE_JP = [...'一二三四五六七八九'].map(c => c + '萬').concat([1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => n + '索'), [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => n + '筒'), [...'東南西北中發白']);
export const FAN_JP = ('- 大四喜 大三元 緑一色 九蓮宝灯 四槓 連七対 十三幺 清幺九 小四喜 小三元 字一色 四暗刻 一色双龍会 一色四同順 一色四節高 一色四歩高 三槓 混幺九 '
  + '七対 七星不靠 全双刻 清一色 一色三同順 一色三節高 全大 全中 全小 清龍 三色双龍会 一色三歩高 全帯五 三同刻 三暗刻 全不靠 組合龍 大于五 小于五 三風刻 '
  + '花龍 推不倒 三色三同順 三色三節高 無番和 妙手回春 海底撈月 槓上開花 搶槓和 碰碰和 混一色 三色三歩高 五門斉 全求人 双暗槓 双箭刻 全帯幺 不求人 双明槓 和絶張 '
  + '箭刻 圏風刻 門風刻 門前清 平和 四帰一 双同刻 双暗刻 暗槓 断幺 一般高 喜相逢 連六 老少副 幺九刻 明槓 缺一門 無字 辺張 坎張 単調将 自摸 花牌 明暗槓').split(' ');
export const FAN_PT = [0].concat(...[[7, 88], [6, 64], [2, 48], [3, 32], [9, 24], [6, 16], [5, 12], [9, 8], [7, 6], [4, 4], [10, 2], [12, 1], [1, 1], [1, 5]].map(([n, v]) => Array(n).fill(v)));

const INK = '#101615', RED = '#d0191c', GREEN = '#0a7a43', BLUE = '#1553bd';
const L = 16, M = 30, R = 44;
// Plain solid shapes: they have to stay countable at 25 px. [x, y] on a 60 × 76 face.
const PIN = [[[M, 38]], [[M, 20], [M, 56]], [[14, 15], [M, 38], [46, 61]], [[L, 20], [R, 20], [L, 56], [R, 56]], [[14, 17], [46, 17], [M, 38], [14, 59], [46, 59]],
  [[L, 14], [R, 14], [L, 40], [R, 40], [L, 62], [R, 62]], [[12, 11], [M, 18], [48, 25], [L, 44], [R, 44], [L, 64], [R, 64]],
  [[L, 11], [R, 11], [L, 29], [R, 29], [L, 47], [R, 47], [L, 65], [R, 65]], [[11, 14], [M, 14], [49, 14], [11, 38], [M, 38], [49, 38], [11, 62], [M, 62], [49, 62]]];
const PCOL = [[RED], [GREEN, BLUE], [BLUE, RED, GREEN], [BLUE, GREEN, GREEN, BLUE], [BLUE, GREEN, RED, GREEN, BLUE], [GREEN, GREEN, RED, RED, RED, RED], [GREEN, GREEN, GREEN, RED, RED, RED, RED], Array(8).fill(BLUE), [GREEN, GREEN, GREEN, RED, RED, RED, BLUE, BLUE, BLUE]];
const PR = [22, 14, 11.5, 12.5, 11, 10.5, 9.2, 8.4, 8.8];
/** Bamboo sticks as lines [x1, y1, x2, y2, colour], and their width. */
const up = (x, y, h, c = GREEN) => [x, y - h / 2, x, y + h / 2, c];
const row = (xs, y, h, cs = []) => xs.map((x, i) => up(x, y, h, cs[i]));
const T3 = [12, M, 48], C3 = [GREEN, RED, BLUE];
const SOU = [[], [7.5, row([M], 20, 21), row([M], 56, 21)], [7.5, row([M], 20, 21), row([L, R], 56, 21)], [7.5, row([L, R], 20, 21), row([L, R], 56, 21)],
  [7, row([13, 47], 19, 20), row([M], 38, 20, [RED]), row([13, 47], 57, 20)], [7, row(T3, 20, 21), row(T3, 56, 21)],
  [7, row([M], 13, 10, [RED]), row(T3, 37, 11), row(T3, 61, 11)],
  // 8 is the M over W of real tiles, so it cannot be taken for the two straight rows of 6.
  [5.5, [[9, 9, 9, 32, GREEN], [51, 9, 51, 32, GREEN], [19, 10, 30, 31, GREEN], [41, 10, 30, 31, GREEN]], [[9, 44, 9, 67, GREEN], [51, 44, 51, 67, GREEN], [30, 45, 19, 66, GREEN], [30, 45, 41, 66, GREEN]]],
  [7, row(T3, 14, 11, C3), row(T3, 38, 9.5, C3), row(T3, 62, 9.5, C3)]];

/** One character centred on x = cx, drawn from its outline: weight and shape do not depend on the phone's fonts. */
const txt = (c, y, size, fill, cx = 30) => { const [w, d] = GLYPH[c], k = size / 1000; return `<path transform="translate(${cx - w * k / 2} ${y}) scale(${k})" d="${d}" fill="${fill}"/>`; };
function face(t) {
  const n = t % 9;
  if (t < 9) return txt('一二三四五六七八九'[n], 37, 38, INK) + txt('萬', 69, 30, RED);
  if (t < 18) {
    if (!n) return `<path d="M30 6c8 0 13 6 12 14 8 5 12 15 8 25-3 8-10 13-16 14l1 7h-10l1-7C15 60 10 50 13 38c2-8 8-11 12-14-5-2-10-2-14 0 3-7 9-18 19-18z" fill="${GREEN}"/><path d="M19 37c9-4 18 0 22 9-7 8-19 7-22-9z" fill="#fff"/><circle cx="33" cy="15" r="3" fill="#fff"/><path d="M42 12l11 4-11 4z" fill="${RED}"/><path d="M19 69h22" stroke="${RED}" stroke-width="6" stroke-linecap="round"/>`;
    const [w, ...rows] = SOU[n];
    return rows.flat().map(([a, b, c, d, k]) => `<path d="M${a} ${b}L${c} ${d}" stroke="${k}" stroke-width="${w}" stroke-linecap="round"/>`).join('');
  }
  if (t < 27) return PIN[n].map(([x, y], i) => {
    const r = PR[n], c = PCOL[n][i];
    const ring = (q, sw) => `<circle cx="${x}" cy="${y}" r="${q}" fill="none" stroke="${c}" stroke-width="${sw}"/>`, dot = q => `<circle cx="${x}" cy="${y}" r="${q}" fill="${c}"/>`;
    return n ? ring(r * 0.83, r * 0.3) + dot(r * 0.36) : ring(20, 4) + ring(11.5, 3.5) + dot(5);
  }).join('');
  if (t === 33) return `<rect x="12" y="11" width="36" height="54" rx="3" fill="none" stroke="${BLUE}" stroke-width="3.5"/>`;
  return txt('東南西北中發'[t - 27], 57, 50, t === 31 ? RED : t === 32 ? GREEN : INK);
}
/** With the corner number on, suit art moves aside so the two never overlap. */
const numbered = t => {
  const no = txt(String(t % 9 + 1), 17, 18, INK, 8.5);
  return (t < 9 ? `<g transform="translate(5 3) scale(.96)">${face(t)}</g>` : `<g transform="${t < 18 ? 'translate(10.5 5) scale(.8 .9)' : 'translate(11 9) scale(.79)'}">${face(t)}</g>`) + no;
};
const body = (fill, edge) => `<rect x=".8" y="1" width="58.4" height="78" rx="7" fill="${edge}"/><rect x="2" y="2" width="56" height="72.5" rx="6" fill="${fill}"/>`;
const COLS = 12;
/** Renders all faces into one image and points the .t class at it, so redrawing the table never touches vector art. */
export async function makeSheet(index) {
  let g = '';
  for (let t = 0; t < 35; t++) {
    const art = t === 34 ? body('#d8542f', '#8e2f17') + '<rect x="9" y="9" width="42" height="58" rx="4" fill="none" stroke="#f3a183" stroke-width="2"/>'
      : body('#fffef9', '#a89c7c') + (index && t < 27 ? numbered(t) : face(t));
    g += `<svg x="${t % COLS * 60}" y="${Math.floor(t / COLS) * 80}" width="60" height="80" viewBox="0 0 60 80">${art}</svg>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="640" viewBox="0 0 720 240">${g}</svg>`;
  let url = 'data:image/svg+xml,' + encodeURIComponent(svg);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const c = document.createElement('canvas'); c.width = 1920; c.height = 640;
    c.getContext('2d').drawImage(im, 0, 0);
    const blob = await new Promise(ok => c.toBlob(ok));
    if (blob) { const u = URL.createObjectURL(blob), p = new Image(); p.src = u; await p.decode(); url = u; makeSheet.keep = p; }
  } catch { /* the vector sheet still works */ }
  document.documentElement.style.setProperty('--sheet', `url("${url}")`);
}
export const tile = (t, cls = '') => { const k = t < 0 ? 34 : t; return `<i class="t ${cls}" data-t="${t}" style="background-position:${k % COLS / (COLS - 1) * 100}% ${Math.floor(k / COLS) * 50}%" role="img" aria-label="${t < 0 ? '裏' : TILE_JP[t]}"></i>`; };
const side = t => `<i class="t side">${tile(t)}</i>`;

/** A meld; the claimed tile lies sideways at the side it came from. */
export function meld(k, owner, open) {
  if (k.hidden) return `<span class="meld">${open ? tile(-1) + tile(k.tile) + tile(k.tile) + tile(-1) : tile(-1).repeat(4)}</span>`;
  const rest = k.t === 1 ? [k.tile - 1, k.tile, k.tile + 1].filter(x => x !== k.take) : Array(k.t).fill(k.tile);
  const s = rest.map(x => tile(x)), pos = [, 0, 1, s.length][(4 + owner - k.from) % 4];
  s.splice(pos, 0, side(k.take));
  return `<span class="meld">${s.join('')}</span>`;
}
