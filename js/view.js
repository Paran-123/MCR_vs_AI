// Pieces that both the player's statistics and the owner's site use, so that the same word and the same picture mean the same thing.
// Sizes are SVG attributes, because the owner's site forbids style="…".
import { WAITS } from './ref.js?v=869e23b0';
import { BY_WAITS, BY_TURN } from './deep.js?v=869e23b0';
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
const C100 = x => sg(-x * 100, 0), money = x => `<b class="${x > 0 ? 'bad' : 'good'}">${C100(x)}点</b>`;
/** What the differences from kdens cost, kind by kind, in points per 100 hands. C: from cost(); cases(list, way): the scenes of one kind. */
export function ledger(C, cases) {
  const L = C.kinds.filter(o => o.me != null && o.each != null), m = Math.max(1e-9, ...L.map(o => Math.abs(o.me))), ok = o => o.level === 'sure' || o.level === 'hint', big = l => l.sort((a, b) => Math.abs(b.me) - Math.abs(a.me)), bad = big(L.filter(o => ok(o) && o.me > 0)), good = big(L.filter(o => ok(o) && o.me <= 0)), open = big(L.filter(o => !ok(o) && o.times >= 5)), rare = big(L.filter(o => !ok(o) && o.times < 5));
  const row = o => { const w = (Math.abs(o.me) / m * 50).toFixed(2); return `<details class="lg"><summary><span class="ln">${o.name}${badge(o.level)}<small>${o.times}回、1回あたり${sg(-o.each)}点</small></span><svg aria-hidden="true"><line class="zero" x1="50%" x2="50%" y1="0" y2="100%"/><rect class="${o.me > 0 ? 'lbad' : 'lgood'}" x="${o.me > 0 ? (50 - w).toFixed(2) : 50}%" y="2" width="${w}%" height="12" rx="2"/></svg><span class="lv2">${money(o.me)}</span></summary><div><p>${o.text}</p><p class="small soft">100局あたりの95%の範囲 ${C100(o.hi)}〜${C100(o.lo)}点。損した手${o.down}回、得した手${o.up}回。${o.level === 'sure' ? '' : o.level === 'hint' ? 'データが増えると変わることがあります。' : 'まだ、損とも得とも言い切れません。'}</p>${cases(o.bad, 'bad')}${cases(o.good, 'good')}</div></details>`; };
  const part = (t, l) => l.length ? `<h3 class="lh">${t}</h3>${l.map(row).join('')}` : '';
  return `<div class="ledger">${part('損している違い', bad)}${part('得している違い', good)}${part(bad.length + good.length ? 'まだ言い切れない違い' : '種類ごとの損得(まだ言い切れません)', open)}${rare.length ? `<details class="rare"><summary>5回未満の違い(${rare.length}種類)</summary>${rare.map(row).join('')}</details>` : ''}<h3 class="lh all"><span>全部の合計(100局あたり)</span>${money(C.total.me)}</h3></div>`;
}
export const costText = C => C.total.me == null ? '' : C.total.level === 'sure' || C.total.level === 'hint' ? `kdensと違う手を選んだことで、<b>100局あたり約${Math.abs(C.total.me * 100).toFixed(0)}点の${C.total.me > 0 ? '損' : '得'}</b>です${badge(C.total.level)}(推定、95%の範囲 ${C100(C.total.hi)}〜${C100(C.total.lo)}点)。` : `kdensと違う手で損をしているか得をしているかは、まだ分かりません(100局あたり${C100(C.total.me)}点、95%の範囲 ${C100(C.total.hi)}〜${C100(C.total.lo)}点)。`;
/** Ways of playing beside somebody else's: in per cent of theirs, except points, which stay points. */
export const styleRows = (l, than) => sorted(l.filter(x => !x.unit).map(x => styleRow(x, than)), q => forest(q, 0, '%')) + (l.some(x => x.unit && x.diff != null) ? '<h3>点数</h3>' + forest(l.filter(x => x.unit).map(x => ({ name: x.name, level: x.level, est: x.diff, lo: x.lo, hi: x.hi, text: `${val(x, x.me)}<small>${than} ${val(x, x.ai)}</small>` })), 1, '点') : '');
/** Needed hands, rounded to what such an estimate is worth. */
export const round = n => { const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.ceil(n / p) * p; };

/** What `byCalls` of deep.js found: [the sentence, the table and the chart, the details]. list: the comparisons, for what is certain. */
export function callParts(w, me, list) {
  const A = w.me, B = w.ai, f2 = x => x == null ? '–' : x.toFixed(2), lv = n => badge(list.find(x => x.name === n)?.level), name = i => i ? `${i}副露` : '門前';
  const say = [[A, me], [B, 'kdens']].map(([x, who]) => `${who}は<b>${pc(x.open.r)}</b>の局で副露し、1局平均<b>${f2(x.mean)}副露</b>`).join('、') + 'です。';
  const row = (n, f) => `<tr><td>${n}</td><td>${f(A)}</td><td>${f(B)}</td></tr>`, head = n => `<thead><tr><th>${n}</th><th>${me}</th><th>kdens</th></tr></thead>`;
  const top = `<table class="tight">${head('1局あたり')}<tbody>${row(`副露率${lv('副露率')}`, x => `${pc(x.open.r)}<small>${pc(x.open.lo)}〜${pc(x.open.hi)}</small>`)}${row(`平均副露数${lv('平均副露数')}`, x => `${f2(x.mean)}<small>${x.lo == null ? '' : `${f2(x.lo)}〜${f2(x.hi)}`}</small>`)}</tbody></table>`;
  const chart = '<h3>副露数ごとの割合</h3>' + bars(A.list.map((x, i) => ({ name: name(i), a: x.share.r, b: B.list[i].share.r, ta: pc(x.share.r), tb: pc(B.list[i].share.r) })), me);
  const cell = x => x.share.k ? `${num(x.share.k)}局<small>${pc(x.share.lo)}〜${pc(x.share.hi)}</small>` : '0局', res = x => x.share.k ? `和了 ${pc(x.win.r, 0)}<small>放銃 ${pc(x.lose.r, 0)}</small><small>平均 ${sg(x.score)}点</small>` : '–';
  const by = (n, f) => `<table class="tight">${head(n)}<tbody>${A.list.map((x, i) => `<tr><td>${name(i)}</td><td>${f(x)}</td><td>${f(B.list[i])}</td></tr>`).join('')}</tbody></table>`;
  const more = `<h3>副露の種類(1局あたり)</h3><table class="tight">${head('種類')}<tbody>${['チー', 'ポン', 'カン'].map((n, i) => row(n, x => f2(x.each[i]))).join('')}${row('副露した局での平均', x => f2(x.called))}</tbody></table><h3>局数と95%の範囲</h3>${by('副露数', cell)}<h3>副露数ごとの和了率・放銃率・平均点</h3>${by('副露数', res)}`
    + `<p class="small soft">局が終わった時の副露の数です。チー・ポン・明槓・加槓を数え、暗槓は数えません。加槓は元のポンと合わせて1副露です。kdensは同じ卓の3人の平均です。鳴きやすい手はもともと良い手のことも多く、長引いた局ほど副露は増えるので、「鳴いたから勝った」とは限りません。</p>`;
  return [say, top + chart, more];
}
/** What `byWaits` of deep.js found: [the sentence, the charts, the tables]. */
export function waitParts(w, me) {
  const few = x => x == null ? '–' : x.toFixed(1), A = w.me, B = w.ai, f0 = x => pc(x, 0), side = (x, who) => `${who}は平均<b>${few(x.copies)}枚</b>待ち${x.walls == null ? '' : `(山に残る予想は${few(x.walls)}枚)`}で、<b>${f0(x.r)}</b>を和了`;
  const say = !A.n && !B.n ? '8番以上で和了できる聴牌が、まだありません。' : [[A, me], [B, 'kdens']].filter(x => x[0].n).map(x => side(...x)).join('、') + 'しています。';
  const cell = x => x.n ? `${f0(x.r)}<small>${x.n}回中${x.k}回</small><small>${f0(x.lo)}〜${f0(x.hi)}</small>` : '–';
  const graph = l => bars(l.map(x => ({ name: x.name, sub: `目安 ${f0(x.ref)}`, a: x.me.r, b: x.ai.r, ta: x.me.n ? f0(x.me.r) : '–', tb: x.ai.n ? f0(x.ai.r) : '–' })), me);
  const list = (name, l) => `<table class="tight"><thead><tr><th>${name}</th><th>${me}</th><th>kdens</th><th>目安</th></tr></thead><tbody>${l.map(x => `<tr><td>${x.name}</td><td>${cell(x.me)}</td><td>${cell(x.ai)}</td><td>${pc(x.ref, 0)}</td></tr>`).join('')}</tbody></table>`;
  const line = (name, f) => `<tr><td>${name}</td><td>${f(A)}</td><td>${f(B)}</td></tr>`, real = x => x.n ? `${x.k}回<small>見込み${x.hope.toFixed(0)}回</small><small>普通は${Math.max(0, Math.round(x.hope - 1.96 * x.dev))}〜${Math.min(x.n, Math.round(x.hope + 1.96 * x.dev))}回</small>` : '–';
  const means = `<table class="tight"><thead><tr><th>8番の聴牌</th><th>${me}</th><th>kdens</th></tr></thead><tbody>${line('できた局', x => `${pc(x.share, 0)}<small>${x.n}回</small>`)}${line('聴牌した巡目', x => few(x.turn))}${line('待ち枚数<small>見えていない枚数</small>', x => few(x.copies))}${A.walls == null && B.walls == null ? '' : line('山の予想枚数', x => few(x.walls))}${line('実際に山にあった枚数', x => few(x.real))}${line('和了率', x => x.n ? `${f0(x.r)}<small>${f0(x.lo)}〜${f0(x.hi)}</small>` : '–')}${line('和了した回数', real)}</tbody></table>`;
  const ref = `<h3>待ちと巡目ごとの目安</h3><table class="tight"><thead><tr><th>聴牌した時</th>${BY_TURN.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${WAITS.by.map((r, i) => `<tr><td>${BY_WAITS[i]}</td>${r.map(([n, k]) => `<td>${pc(k / n, 0)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const how = `<p class="small soft">1局に1回、8番以上で和了できる聴牌に初めてなった時の待ちで数え、その局で和了した割合を出しています(後で待ちを変えた局も含みます)。「目安」はAI同士の対局${num(WAITS.hands)}局(聴牌${num(WAITS.times)}回)の割合です。「見込み」は、待ち枚数と巡目が同じ時の目安を足した回数です。幅は95%の範囲で、回数が少ないほど広くなります。</p>`;
  return [say, A.n || B.n ? graph(w.copies) : '', `${means}<h3>待ち枚数ごと</h3>${list('待ち枚数', w.copies)}${w.walls ? `<h3>山の予想枚数ごと</h3>${list('山の予想', w.walls)}` : ''}${ref}${how}`];
}
