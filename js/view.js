// Pieces that both the player's statistics and the owner's site use, so that the same word and the same picture mean the same thing.
// Sizes are SVG attributes, because the owner's site forbids style="…".
export const sg = (x, d = 1) => x == null ? '–' : (+x.toFixed(d) > 0 ? '+' : '') + (+x.toFixed(d) === 0 ? (0).toFixed(d) : x.toFixed(d)).replace('-', '−');
export const pc = (x, d = 1) => x == null ? '–' : (x * 100).toFixed(d) + '%', num = x => x == null ? '–' : Math.round(x).toLocaleString('ja-JP'), pv = p => p == null ? '–' : p < 0.001 ? '0.001未満' : p.toFixed(3);
/** What `judge` found, in words. */
export const LEVEL = { sure: 'はっきり', hint: 'ありそう', same: 'ほぼ同じ', open: '不明', few: 'データ不足' };
export const badge = (l, to) => l === 'sure' || l === 'hint' || l === 'same' ? ` <span class="lv ${l}">${LEVEL[l]}</span>` : '';
export const legend = (a, b) => `<div class="key"><span><i class="new"></i>${a}</span><span><i class="back"></i>${b}</span></div>`;
/** Estimates with their range around a middle line. rows: {name, sub, est, lo, hi, text, level, to} */
export function forest(rows, d = 1, u = '', axis = true) {
  const v = rows.flatMap(r => r.est == null ? [] : [Math.abs(r.est), ...(r.lo == null ? [] : [Math.abs(r.lo), Math.abs(r.hi)])]).sort((a, b) => a - b), m = Math.max(1e-9, Math.min(v.at(-1) ?? 1, (v[Math.floor(v.length * 0.8)] ?? 1) * 1.6)) * 1.06, at = x => Math.max(0, Math.min(100, 50 + x / m * 50)), q = x => x.toFixed(2) + '%';
  return `<div class="ests">${axis ? `<div class="est axis" aria-hidden="true"><span></span><div class="ax"><span>${sg(-m, d)}${u}</span><span>0</span><span>${sg(m, d)}${u}</span></div><span></span></div>` : ''}${rows.map(r => `<div class="est"><span class="en">${r.to ? `<a href="#${r.to}">${r.name}</a>` : r.name}${badge(r.level)}${r.sub ? `<small>${r.sub}</small>` : ''}</span><svg aria-hidden="true"><line class="zero" x1="50%" x2="50%" y1="0" y2="100%"/>${r.est == null ? '' : `${r.lo == null ? '' : `<rect class="ci" x="${q(at(r.lo))}" y="6" width="${q(at(r.hi) - at(r.lo))}" height="4" rx="2"/>`}<circle class="dot" cx="${q(at(r.est))}" cy="8" r="5"/>`}</svg><span class="ev">${r.text ?? sg(r.est, d) + u + (r.lo == null ? '' : `<small>${sg(r.lo, d)}〜${sg(r.hi, d)}</small>`)}</span></div>`).join('')}</div>`;
}
/** Two bars per row. rows: {name, sub, a, b, ta, tb, level} */
export function bars(rows, me = 'プレイヤー', ai = 'kdens') {
  const m = Math.max(1e-9, ...rows.flatMap(r => [r.a ?? 0, r.b ?? 0])), w = x => ((x ?? 0) / m * 100).toFixed(2) + '%';
  return legend(me, ai) + `<div class="ests">${rows.map(r => `<div class="est"><span class="en">${r.name}${badge(r.level)}${r.sub ? `<small>${r.sub}</small>` : ''}</span><svg aria-hidden="true"><rect class="fnew" y="0" width="${w(r.a)}" height="7" rx="2"/><rect class="fback" y="9" width="${w(r.b)}" height="7" rx="2"/></svg><span class="ev">${r.ta}<small>${ai} ${r.tb}</small></span></div>`).join('')}</div>`;
}
/** What was found first; what cannot be told yet waits behind a line, unless there is nothing else. */
export function sorted(rows, f) {
  const ok = rows.filter(r => r.level === 'sure' || r.level === 'hint'), same = rows.filter(r => r.level === 'same'), no = rows.filter(r => !ok.includes(r) && !same.includes(r)), more = (t, l, open) => l.length ? `<details ${open ? 'open' : ''}><summary>${t}(${l.length})</summary>${f(l)}</details>` : '';
  return (ok.length ? f([...ok].sort((a, b) => (a.level === 'hint') - (b.level === 'hint'))) : '') + more('ほぼ同じと言える項目', same, !ok.length) + more('まだ分からない項目', no, !ok.length && !same.length);
}
/** Findings, the certain ones first. */
export const top2 = l => [...l.filter(x => x.level === 'sure'), ...l.filter(x => x.level === 'hint')];
export const val = (x, y) => y == null ? '–' : x.unit ? sg(y) + x.unit : x.kind === 'r' ? pc(y) : y.toFixed(x.d);
export const styleRow = (x, than) => ({ name: x.name, sub: x.luck ? '運なので判定しません' : x.good ? x.good > 0 ? '高い方が良い' : '低い方が良い' : '', level: x.luck ? 'few' : x.level, est: x.diff == null || !x.ai ? null : x.diff / x.ai * 100, lo: x.se && x.ai && x.p != null ? x.lo / x.ai * 100 : null, hi: x.se && x.ai && x.p != null ? x.hi / x.ai * 100 : null, text: `${val(x, x.me)}<small>${than} ${val(x, x.ai)}</small>` });
/** Ways of playing beside somebody else's: in per cent of theirs, except points, which stay points. */
export const styleRows = (l, than) => sorted(l.filter(x => !x.unit).map(x => styleRow(x, than)), q => forest(q, 0, '%')) + (l.some(x => x.unit && x.diff != null) ? '<h3>点数</h3>' + forest(l.filter(x => x.unit).map(x => ({ name: x.name, level: x.level, est: x.diff, lo: x.lo, hi: x.hi, text: `${val(x, x.me)}<small>${than} ${val(x, x.ai)}</small>` })), 1, '点') : '');
/** Needed hands, rounded to what such an estimate is worth. */
export const round = n => { const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.ceil(n / p) * p; };
