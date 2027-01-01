// Tile pictures (one sheet per style, made by tools/tile_sheet.mjs), plus Japanese names for tiles, winds and fans.
export const WIND = ['東', '南', '西', '北'];
export const TILE_JP = [...'一二三四五六七八九'].map(c => c + '萬').concat([1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => n + '索'), [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => n + '筒'), [...'東南西北中發白']);
export const FAN_JP = ('- 大四喜 大三元 緑一色 九蓮宝灯 四槓 連七対 十三幺 清幺九 小四喜 小三元 字一色 四暗刻 一色双龍会 一色四同順 一色四節高 一色四歩高 三槓 混幺九 '
  + '七対 七星不靠 全双刻 清一色 一色三同順 一色三節高 全大 全中 全小 清龍 三色双龍会 一色三歩高 全帯五 三同刻 三暗刻 全不靠 組合龍 大于五 小于五 三風刻 '
  + '花龍 推不倒 三色三同順 三色三節高 無番和 妙手回春 海底撈月 槓上開花 搶槓和 碰碰和 混一色 三色三歩高 五門斉 全求人 双暗槓 双箭刻 全帯幺 不求人 双明槓 和絶張 '
  + '箭刻 圏風刻 門風刻 門前清 平和 四帰一 双同刻 双暗刻 暗槓 断幺 一般高 喜相逢 連六 老少副 幺九刻 明槓 缺一門 無字 辺張 坎張 単調将 自摸 花牌 明暗槓').split(' ');
export const FAN_PT = [0].concat(...[[7, 88], [6, 64], [2, 48], [3, 32], [9, 24], [6, 16], [5, 12], [9, 8], [7, 6], [4, 4], [10, 2], [12, 1], [1, 1], [1, 5]].map(([n, v]) => Array(n).fill(v)));

const COLS = 12;
/** Points the .t class at the tile sheet, with or without corner numbers, once it is loaded. */
export async function makeSheet(numbers) {
  const im = new Image();
  im.src = new URL(numbers ? '../tiles-num.webp' : '../tiles.webp', import.meta.url);
  await im.decode().catch(() => {});
  makeSheet.keep = im;
  document.documentElement.style.setProperty('--sheet', `url("${im.src}")`);
}
export const tile = (t, cls = '') => { const k = t < 0 ? 34 : t; return `<i class="t ${cls}" data-t="${t}" style="background-position:${k % COLS / (COLS - 1) * 100}% ${Math.floor(k / COLS) * 50}%" role="img" aria-label="${t < 0 ? '裏' : TILE_JP[t]}"></i>`; };
const side = t => `<i class="t side">${tile(t)}</i>`;

/** A meld; the claimed tile lies sideways at the side it came from, and the tile added to a pung lies on top of it. */
export function meld(k, owner, open) {
  if (k.hidden) return `<span class="meld">${open ? tile(-1) + tile(k.tile) + tile(k.tile) + tile(-1) : tile(-1).repeat(4)}</span>`;
  const rest = k.t === 1 ? [k.tile - 1, k.tile, k.tile + 1].filter(x => x !== k.take) : Array(k.added ? 2 : k.t).fill(k.tile);
  const s = rest.map(x => tile(x)), pos = [, 0, 1, s.length][(4 + owner - k.from) % 4];
  s.splice(pos, 0, k.added ? `<span class="pile">${side(k.take).repeat(2)}</span>` : side(k.take));
  return `<span class="meld">${s.join('')}</span>`;
}
