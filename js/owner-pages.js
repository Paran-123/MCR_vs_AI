// What the owner's site shows: one function per page, from the answers of report.js. Pages link to each other with #addresses (see owner.js).
// The page's rules forbid style="…" in HTML, so sizes are SVG attributes and tiles get their picture from owner.css.
import { decode, replay } from './engine.js?v=869e23b0';
import { spots } from './situ.js?v=869e23b0';
import { LEN, LENS } from './stats.js?v=869e23b0';
import { FAN_JP, FAN_PT, TILE_JP, WIND } from './tiles.js?v=869e23b0';
import { sg, pc, num, pv, LEVEL, badge, legend, forest, bars, sorted, top2, val, styleRow, styleRows, round, ledger, costText, waitParts, callParts } from './view.js?v=869e23b0';
import { week, back, habit, need, people, standing, KEEP, DEEP } from './report.js?v=869e23b0';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), DAY = 864e5;
const jp = at => new Date(at + 9 * 36e5).toISOString().slice(0, 16).replace('T', ' ').replaceAll('-', '/'), dayOf = at => new Date(at + 9 * 36e5).toISOString().slice(0, 10);

// ---------- pieces ----------
const go = (to, text, cls = '') => `<a href="#${to}" class="${cls}">${text}</a>`;
const tie = (V, page) => V.who ? V.who + (page === 'top' ? '' : '-' + page) : page === 'top' ? '' : page;   // a page of the same person, or of everybody
const sec = (title, lead, body = '', more = '', word = '数字の表') => `<section><h2>${title}</h2>${lead ? `<p class="lead">${lead}</p>` : ''}${body}${more ? `<details><summary>${word}</summary>${more}</details>` : ''}</section>`;
const grid = (head, rows, cls = '') => `<div class="scroll" tabindex="0"><table class="${cls}"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const small = t => `<p class="small soft">${t}</p>`, tile = (k, v, s = '') => `<div><dt>${k}</dt><dd>${v}<small>${s}</small></dd></div>`, tiles = l => `<dl class="tiles">${l.join('')}</dl>`;
const WAIT = '<p class="soft" id="wait" role="status">分析中…</p>', NONE = '<p class="soft">この期間の対局データは、まだありません。</p>';
const BAND = '点は推定値、帯は95%の範囲(本当の値がありそうな幅)です。';
const draws = [];   // charts that need the real width
const fig = (id, label, f) => { draws.push([id, f]); return `<svg class="fig" id="${id}" role="img" aria-label="${label}"></svg><p class="tip" id="${id}-tip"></p>`; };
const steps = span => [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 1e4, 2e4, 5e4].find(s => span / s <= 4.5) ?? span;
const tell = (el, t) => { document.getElementById(el.id + '-tip').textContent = t; };
/** Columns over days: two parts (n, of which fresh). */
function columns(el, d, say) {
  const W = el.clientWidth, H = 180, l = 34, b = 22, t = 8, top = Math.max(4, ...d.map(x => x.n)), step = Math.max(1, steps(top)), hi = Math.ceil(top / step - 1e-9) * step, y = v => t + (H - t - b) * (1 - v / hi), w = (W - l) / d.length, bw = Math.max(1, Math.min(24, w - 2)), x = i => l + w * i + (w - bw) / 2;
  let s = ''; for (let v = 0; v <= hi; v += step) s += `<path class="grid" d="M${l} ${y(v)}H${W}"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const gap = Math.ceil(d.length / Math.max(2, Math.floor((W - l) / 64)));
  d.forEach((q, i) => { const old = q.n - q.fresh, h1 = y(0) - y(old), h2 = y(0) - y(q.fresh); if (old) s += `<rect class="fback" x="${x(i)}" y="${y(old)}" width="${bw}" height="${h1}"/>`; if (q.fresh) s += `<rect class="fnew" x="${x(i)}" y="${y(q.n)}" width="${bw}" height="${Math.max(1, h2 - (old && h2 > 4 ? 2 : 0))}"/>`; if ((d.length - 1 - i) % gap === 0) s += `<text x="${Math.min(W - 16, Math.max(l + 14, x(i) + bw / 2))}" y="${H - 5}" text-anchor="middle">${+q.day.slice(5, 7)}/${+q.day.slice(8)}</text>`; });
  el.innerHTML = s + `<rect class="hit" x="${l}" y="0" width="${W - l}" height="${H}"/>`;
  const tip = i => tell(el, say(d[i])); el.onpointermove = el.onpointerdown = e => tip(Math.max(0, Math.min(d.length - 1, Math.floor((e.clientX - el.getBoundingClientRect().left - l) / w)))); tip(d.length - 1);
}
/** Lines over x, with an optional band. o: {x, me, ai, lo, hi, unit, marks, say, start} */
function lines(el, o) {
  const W = el.clientWidth, H = 190, l = 44, b = 22, t = 10, all = [...o.me, ...(o.ai ?? []), ...(o.lo ? [o.lo.at(-1), o.hi.at(-1), ...o.lo.slice(o.cut ?? 0), ...o.hi.slice(o.cut ?? 0)] : []), 0], a = Math.min(...all), z = Math.max(...all), step = steps(z - a || 1), lo = Math.floor(a / step + 1e-9) * step, hi = Math.max(lo + step, Math.ceil(z / step - 1e-9) * step), x0 = o.x[0], x1 = o.x.at(-1), dg = step < 1 ? 1 : 0;
  const x = v => l + (W - l - 10) * (v - x0) / (x1 - x0 || 1), y = v => t + (H - t - b) * (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)), run = v => v.map((q, i) => `${i ? 'L' : 'M'}${x(o.x[i]).toFixed(1)} ${y(q).toFixed(1)}`).join('');
  let s = ''; for (let v = lo; v <= hi + 1e-9; v += step) s += `<path class="${Math.abs(v) < 1e-9 && lo < 0 ? 'base' : 'grid'}" d="M${l} ${y(v)}H${W}"/><text x="${l - 6}" y="${y(v) + 4}" text-anchor="end">${lo < 0 ? sg(v, dg) : v.toFixed(dg)}${o.unit ?? ''}</text>`;
  const mk = o.marks ?? (() => { const g = Math.max(1, steps(x1 - x0)), m = []; for (let v = Math.ceil(x0 / g) * g; v <= x1; v += g) m.push(v); return m; })(); for (const v of mk) s += `<text x="${Math.min(W - 14, x(v))}" y="${H - 5}" text-anchor="middle">${v}</text>`;
  if (o.lo) s += `<path class="area" d="${run(o.hi)}${o.lo.map((_, i) => { const k = o.lo.length - 1 - i; return `L${x(o.x[k]).toFixed(1)} ${y(o.lo[k]).toFixed(1)}`; }).join('')}Z"/>`;
  const line = (v, c) => `<path class="${c}" d="${run(v)}"/><circle class="${c}d" cx="${x(x1)}" cy="${y(v.at(-1))}" r="4"/>`;
  el.innerHTML = s + (o.ai ? line(o.ai, 'lback') : '') + line(o.me, 'lnew') + `<line class="cross" y1="${t}" y2="${H - b}"/><rect class="hit" width="${W}" height="${H}"/>`;
  const tip = i => { const c = el.querySelector('.cross'); c.setAttribute('x1', x(o.x[i])); c.setAttribute('x2', x(o.x[i])); tell(el, o.say(i)); };
  el.onpointermove = el.onpointerdown = e => { const v = x0 + (e.clientX - el.getBoundingClientRect().left - l) / (W - l - 10) * (x1 - x0); let k = 0; o.x.forEach((q, i) => { if (Math.abs(q - v) < Math.abs(o.x[k] - v)) k = i; }); tip(k); }; tip(o.start ?? o.x.length - 1);
}
/** When people play: weekday by three hours, Japanese time. */
function heat(hs) {
  const c = Array.from({ length: 7 }, () => new Array(8).fill(0)); for (const h of hs) { const d = new Date(h.at + 9 * 36e5); c[(d.getUTCDay() + 6) % 7][d.getUTCHours() / 3 | 0]++; }
  const m = Math.max(1, ...c.flat()); return `<div class="scroll"><table class="heat"><thead><tr><th></th>${[0, 3, 6, 9, 12, 15, 18, 21].map(h => `<th>${h}時</th>`).join('')}</tr></thead><tbody>${c.map((r, i) => `<tr><th>${'月火水木金土日'[i]}</th>${r.map(v => `<td class="h${v ? 1 + Math.min(4, Math.floor(v / m * 4.999)) : 0}">${v || ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const pai = (t, c = '') => `<i class="t ${c}" data-t="${t}" role="img" aria-label="${TILE_JP[t]}"></i>`, pais = (l, c) => l.map(t => pai(t, c)).join('');
const act = a => { const d = decode(a); return d.k === 'pass' ? '見送り' : d.k === 'play' ? pai(d.tile) + '切り' : d.k === 'chi' ? 'チー' + pais([d.tile - 1, d.tile, d.tile + 1]) : ({ peng: 'ポン', gang: 'カン', angang: '暗カン', bugang: '加カン', hu: '和了' }[d.k] ?? '') + (d.tile == null ? '' : pai(d.tile)); };
const main2 = r => r.fans.slice().sort((a, b) => FAN_PT[b[0]] - FAN_PT[a[0]]).slice(0, 2).map(f => FAN_JP[f[0]]).join('・');
const result = h => { const r = h.result; return r.type === 'draw' ? '流局' : `${r.winner === h.seat ? r.type === 'tsumo' ? 'ツモ和了' : 'ロン和了' : r.from === h.seat && r.type === 'ron' ? '放銃' : 'ほかの人の和了'} ${r.fan}番`; };
/** Worked out here only for the page of one hand. */
const rate = (rules, h) => { const q = h.an ? spots(rules, h) : []; return q.length ? q.filter(x => x.same).length / q.length : null; };
const lost = (rules, h) => { const q = h.an ? spots(rules, h).filter(x => !x.same && x.loss != null) : []; return h.an ? q.reduce((t, x) => t + x.loss, 0) : null; };
const sums = (V, h) => { if (!h.an) return ['–', '–']; const x = V.sums?.get(h.id); return x ? [pc(x[0], 0), x[1].toFixed(1)] : ['…', '…']; };
const handRows = (V, l) => grid(['対局', ...(V.who ? [] : ['人']), '席', '結果', '点', '一致率', '判断の損', '検討'], l.map(h => [go('hand-' + h.id, jp(h.at).slice(5)), ...(V.who ? [] : [go(V.names.get(h.player), V.names.get(h.player))]), WIND[h.quan] + '場' + WIND[h.seat] + '家', result(h) + (h.result.fans?.length ? `<small>${main2(h.result)}</small>` : ''), sg(h.result.scores[h.seat], 0), ...sums(V, h), go(`hand-${h.id}@all`, '開く')]));

// ---------- sentences ----------
const few = (U, who) => U.many || who ? '' : `<p class="warn">まだ${U.k}人分${U.k >= 10 ? 'で、少数の人に偏っている' : ''}なので、「この人たち」についての結果です。プレイヤー一般の傾向と言うには、10人以上が偏りなく打つ必要があります。</p>`;
function power(V) {
  const S = V.strength, h = V.who && V.peer?.x ? { kind: 'one', mean: V.peer.x.est, lo: V.peer.x.est - 1.96 * V.peer.x.sd, hi: V.peer.x.est + 1.96 * V.peer.x.sd, p: S.head?.p, look: S.head?.look } : S.head;
  if (!h) return S.n < 20 ? `強さの判定には20局以上必要です(いま${S.n}局)。` : '強さはまだ判定できません。';
  const w = h.kind === 'people' ? '平均的なプレイヤー' : V.who || `この${S.U.k}人`, r = `95%の範囲 ${sg(h.lo)}〜${sg(h.hi)}点`, side = h.mean < 0 ? '弱い' : '強い', far = `1局あたり${Math.abs(h.mean).toFixed(1)}点`;
  const out = h.lo > 0 || h.hi < 0; return out && h.look < 0.05 ? `${w}は、kdensより<b>${far}${side}</b>と言えます(${r})。` : out ? `${w}は、kdensより<b>${far}${side}ようです</b>(${r})。ただし、まだ確定とは言えません。` : `${w}とkdensの<b>どちらが強いかは、まだ分かりません</b>。推定は1局あたり${sg(h.mean)}点です(${r})。`;
}
const says = (x, than = 'kdens') => `<b>${x.name}</b>が${than}より${x.name === '平均副露数' ? x.diff > 0 ? '多い' : '少ない' : x.diff > 0 ? '高い' : '低い'}(${val(x, x.me)}、${than}は${val(x, x.ai)})${x.good ? (x.diff > 0) === (x.good > 0) ? '。良い点です' : '。直したい点です' : ''}${badge(x.level)}`;
function weekText(V) {
  const v = new Map(V.visits.map(x => [x.day, x.devices])), end = Date.parse(V.today), from = V.visits.length ? Date.parse(V.visits[0].day) : end, d = []; for (let t = from; t < end; t += DAY) d.push(v.get(new Date(t).toISOString().slice(0, 10)) ?? 0);
  const w = week(d); if (!w) return `増えているかの判定には、丸14日分の記録が必要です(いま${d.length}日分)。`;
  if (!w.ratio) return `直近7日は${w.a}台、その前の7日は${w.b}台です。増減の判定には、どちらも10台以上必要です。`;
  const p = x => sg((x - 1) * 100, 0) + '%'; return `直近7日は${w.a}台で、その前の7日(${w.b}台)から${p(w.ratio)}です。${w.p < 0.05 ? `<b>${w.ratio > 1 ? '増えている' : '減っている'}ようです</b>` : '増減があるとは言えません'}(95%の範囲 ${p(w.lo)}〜${p(w.hi)})。`;
}
const styleTable = (l, me, than) => grid(['項目', me, than, '差', '95%の範囲', '補正後のp値', '1割の差が分かる局数'], l.map(x => { const k = x.kind === 'r' ? 100 : 1, d = x.kind === 'r' ? 1 : x.d; return [x.name, val(x, x.me), val(x, x.ai), x.diff == null ? '–' : sg(x.diff * k, d), x.se && x.p != null ? `${sg(x.lo * k, d)}〜${sg(x.hi * k, d)}` : '–', pv(x.adj), x.need ? '約' + num(round(x.need)) : '–']; }));
const fanRow = x => ({ name: x.name, sub: x.pt + '番', a: x.me, b: x.ai, ta: pc(x.me), tb: pc(x.ai), level: x.level });
const casesOf = (V, l) => l.length ? `<div class="links small">実例: ${l.slice(0, 4).map(({ h, r }) => go(`hand-${h.id}@${r.k}`, `${jp(h.at).slice(5, 10)} ${r.turn + 1}巡目`)).join(' ')}</div>` : '';

const lossCases = V => (l, way) => l.length ? `<h4>${way === 'bad' ? '損が大きかった場面' : '得が大きかった場面'}</h4><ul class="lc">${l.map(({ h, r }) => `<li><a href="#hand-${h.id}@${r.k}">${jp(h.at).slice(5, 10)} ${r.turn + 1}巡目</a><span>${act(r.act)}</span><span>kdens ${act(r.best)}</span><b class="${way}">${sg(-r.loss)}点</b></li>`).join('')}</ul>` : '';
/** The findings of each page in a few words, each with a link to it. */
function findings(V) {
  // a page with nothing to tell yet takes one line with the others like it, instead of a box of its own
  const calm = [], it = (page, name, body) => { if (body.startsWith('<p>!')) { calm.push(go(tie(V, page), name)); return ''; } return `<li><h3>${go(tie(V, page), name + ' ›')}</h3>${body}</li>`; }, list = (l, none) => l.length ? `<ul>${l.slice(0, 4).map(x => `<li>${x}</li>`).join('')}</ul>` : `<p>${none}</p>`, { strength: S, style: st, fans: f, weak: w } = V;
  const out = `${V.who ? '' : it('visits', '訪問', `<p>${weekText(V)}</p>`)}${it('power', '人とAI、どちらが強いか', S ? `<p>${power(V)}</p>` : WAIT)}
    ${it('style', '打ち方', st ? list(top2(st.list).map(x => says(x)), '!') : WAIT)}
    ${it('fans', '役', f ? list(top2(f.list).map(x => `<b>${x.name}</b>の和了がkdensより${x.me > x.ai ? '多い' : '少ない'}(${pc(x.me)}、kdensは${pc(x.ai)})${badge(x.level)}`), '!') : WAIT)}
    ${V.who ? '' : it('differ', '人による違い', V.vary ? list(top2(V.vary.list).map(x => `<b>${x.name}</b>は人によって違う${badge(x.level)}`), '!') : WAIT)}
    ${it('weak', '苦手と癖', w ? w.n ? (w.cost.total.me != null ? `<p>${costText(w.cost)}</p>` : '') + list([...top2(w.habits).map(x => `<b>${x.name}</b>(${x.n}回、逆は${x.other}回)${badge(x.level)}`), ...top2(w.spots).filter(x => x.diff < 0).map(x => `<b>${x.name}</b>が苦手${badge(x.level)}`)], 'はっきりした癖や苦手は、まだありません。') : '<p>検討済みの対局がまだありません。</p>' : WAIT)}`;
  return `<ul class="says">${out}</ul>${calm.length ? `<p class="small soft">はっきりした違いがまだ無い項目: ${calm.join('、')}</p>` : ''}`;
}
const ROOM = 270000;   // hands until tools/collect.sql takes no more (400 MB at about 1.45 KB each, measured)
/** Hands whose player closed the app before the review was finished. */
const undone = V => { const n = V.todo.filter(h => !V.who || V.names.get(h.player) === V.who).length, t = V.todo.length; return !t || !n && !V.working ? '' : `<div class="undone"><p>${V.working ? `<b id="work" role="status">${V.working}</b>` : `<b>まだ検討されていない局が${num(n)}局</b>あります。`}</p>${V.working ? '' : `<button id="dowork" class="pri">${n < t ? `全員の分(${num(t)}局)を` : 'まとめて'}検討する</button>`}${V.failed ? `<p class="err">${String(V.failed).replace(/[<>&]/g, '')}</p>` : ''}${small('打った人が、検討が終わる前にアプリを閉じた局です。この端末のkdensが1局あたり数秒で検討し、結果を保存します。終わるまでこのページを開いておいてください。')}</div>`; };
function trust(V) {
  const S = V.strength, U = S.U, n = S.n, g = [[n >= 300, '300局以上', `${num(n)}局`], [U.k >= 30, '30人以上', `${U.k}人`], [U.eff >= 15, '特定の人に偏らない', `実質${U.eff.toFixed(1)}人分`], [n > 0 && S.reviewed / n >= 0.6, '6割以上が検討済み', n ? pc(S.reviewed / n, 0) : '–']];
  return sec('データの量', g.every(x => x[0]) ? '細かい違いまで判定できる量があります。' : 'まだ足りない所があります。足りない間は「まだ分からない」が多く出ます。', `<ul class="goals">${g.map(([ok, t, v]) => `<li><span class="${ok ? 'ok' : 'no'}">${ok ? '十分' : '不足'}</span>${t}<b>${v}</b></li>`).join('')}<li><span class="${V.stored < ROOM * 0.8 ? 'ok' : 'no'}">${V.stored < ROOM * 0.8 ? '余裕あり' : '残りわずか'}</span>保存場所(約${num(ROOM / 1e4)}万局まで)<b>${num(V.stored)}局</b></li></ul>${V.bad ? small(`ルールどおりに再現できず、除いた対局が${V.bad}局あります。`) : ''}${small('同意して送った人の分だけです。同意しなかった人は打ち方が違うかもしれないので、「利用者全員」の結果とは言い切れません。')}`);
}

// ---------- where a difference in points comes from ----------
const PART = ['牌の運', '和了の多さ', '和了の大きさ', '放銃の多さ', '放銃の大きさ', 'ほかの人の和了'];
/** What a part is made of, in numbers one can picture. */
function partFacts(P, i) { const [w, d] = [P.win, P.lose], p = v => v == null ? '–' : sg(v, 0) + '点'; return [null, [pc(w[0].r), pc(w[1].r)], [p(w[0].s), p(w[1].s)], [pc(d[0].r), pc(d[1].r)], [p(d[0].s), p(d[1].s)], null][i]; }
const partChart = (P, A, B) => forest(P.list.map((x, i) => { const f = partFacts(P, i); return { name: x.name, sub: f ? `${f[0]}、${B} ${f[1]}` : i ? 'ツモられた点と、8点の支払い' : '配牌やツモの良し悪し', est: x.diff, lo: x.lo ?? undefined, hi: x.hi ?? undefined, text: x.lo == null ? `${sg(x.diff)}点<small>回数不足</small>` : undefined, level: x.level === 'luck' ? undefined : x.level }; }), 1, '点') + small(`右ほど${A}の得です(1局あたりの点)。${BAND}「牌の運」は、同じ牌山をkdensが打った点数から見積もり、ほかの項目からは取り除いてあります。そのため、配牌が悪いわりに和了した人は、和了率が同じでも「和了の多さ」がプラスになります${P.reviewed < P.n + P.m ? '(検討済みの局だけ)' : ''}。`);
const partTable = (P, A, B) => grid(['内訳', A, B, '点への影響', '95%の範囲', '補正後のp値', '前半', '後半'], [...P.list.map((x, i) => { const f = partFacts(P, i) ?? ['', '']; return [x.name, f[0], f[1], sg(x.diff), x.lo == null ? '回数不足' : `${sg(x.lo)}〜${sg(x.hi)}`, pv(x.adj), sg(x.early), sg(x.late)]; }), ['<b>合計</b>', '', '', `<b>${sg(P.raw.diff)}</b>`, P.raw.lo == null ? '–' : `${sg(P.raw.lo)}〜${sg(P.raw.hi)}`, '', '', '']]) + small(`前半・後半は、${A}の対局を古い順に半分に分けたものです。両方で同じ向きなら、たまたまではない見込みが上がります(40局から)。「多さ」は回数の差を2人の平均の大きさで、「大きさ」は1回の点の差を2人の平均の回数で点に直したものです。`.replaceAll('2人', B === 'ほかの人' || B === 'kdens' ? '両方' : '2人'));
function partText(P, A, B) {
  const up = P.raw.diff >= 0, s = up ? 1 : -1, real = P.list.slice(1).filter(x => x.diff * s > 0).sort((a, b) => (b.diff - a.diff) * s), sure = top2(real), luck = P.list[0].diff, big = sure[0] ?? real[0], share = Math.abs(P.raw.diff) >= 0.5 && luck * s > 0 ? luck / P.raw.diff : 0;
  return `${A}は${B}より、1局平均で<b>${Math.abs(P.raw.diff).toFixed(1)}点${up ? '多く勝って' : '負けて'}います</b>。${share > 1 ? `ただし牌の運が${sg(luck)}点あり、<b>運を除くと${sg(P.fair.diff)}点</b>です。` : share >= 0.3 ? `そのうち${Math.abs(luck).toFixed(1)}点は牌の運です。` : ''}${sure.length ? `運のほかでは、${sure.map(x => `<b>${x.name}</b>(${sg(x.diff)}点)${badge(x.level)}`).join('と')}が${up ? '勝因' : '敗因'}です。` : big ? `運のほかで一番大きいのは<b>${big.name}</b>(${sg(big.diff)}点)ですが、まだ偶然でも説明できる大きさです。` : ''}`;
}
const choiceChart = (V, C, A, B) => C.total.diff == null || C.n < 1 || C.m < 1 ? small('検討済みの対局がまだ足りません。') : `<p>kdensと違う手による損は、${A}の方が1局あたり<b>${Math.abs(C.total.diff).toFixed(1)}点${C.total.diff >= 0 ? '少ない' : '多い'}</b>という推定です${C.total.lo == null ? '' : `(95%の範囲 ${sg(C.total.lo)}〜${sg(C.total.hi)})`}。${badge(C.total.level)}</p>` + [...C.list].sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, 8).map(x => `<details class="cut"><summary><span>${x.name}${badge(x.level)}<small>1局あたり ${sg(x.diff, 2)}点</small></span></summary>${small(`${x.text}100局あたり、${A}は${(x.times[0] / C.n * 100).toFixed(0)}回、${B}は${(x.times[1] / C.m * 100).toFixed(0)}回です。`)}${x.cases.length ? `<p class="small">${x.diff < 0 ? A : B}が損した場面:</p><ul class="lc">${x.cases.map(({ h, r }) => `<li><a href="#hand-${h.id}@${r.k}">${jp(h.at).slice(5, 10)} ${r.turn + 1}巡目</a><span>${act(r.act)}</span><span>kdens ${act(r.best)}</span><b class="bad">${sg(-r.loss)}点</b></li>`).join('')}</ul>` : ''}</details>`).join('') + small(`差の大きい順に8つです。プラスは${A}の方が損が少ない種類です。押すと実際の場面が出ます。点はアプリの推定した期待点で、運の影響が小さい見方です(検討済み ${A} ${num(C.n)}局、${B} ${num(C.m)}局)。`);
const choiceTable = (C, A, B) => grid(['種類', A, B, '差(1局あたり)', '95%の範囲', '補正後のp値'], [C.total, ...C.list].map(x => [x.name, x.times ? x.times[0] + '回' : '', x.times ? x.times[1] + '回' : '', sg(x.diff, 2), x.lo == null ? '–' : `${sg(x.lo, 2)}〜${sg(x.hi, 2)}`, pv(x.adj)]));
/** The reasons in short, the surest first: at most five, and only what passed. */
function reasons(W, me, up) {
  const s = up ? 1 : -1, out = [], add = (name, body) => out.push(`<li><b>${name}</b><p>${body}</p></li>`);
  for (const x of top2(W.choices.list).filter(x => x.diff * s > 0)) add(x.name + (up ? 'が少ない' : ''), `この判断での損が、1局あたり${Math.abs(x.diff).toFixed(1)}点${up ? '少ない' : '多い'}です${badge(x.level)}`);
  for (const x of top2(W.ways).filter(x => !x.good || (x.diff * x.good > 0) === up)) add(x.name, `${val(x, x.me)}で、ほかの人は${val(x, x.ai)}です${badge(x.level)}${x.good ? '' : '。良いか悪いかは決まらない、打ち方の特徴です'}`);
  for (const x of top2(W.fans.list)) add(x.name + 'の和了', `和了の${pc(x.me)}に付いていて、ほかの人は${pc(x.ai)}です${badge(x.level)}`);
  return out.slice(0, 5).join('') || `<li><p>打ち方や判断に、確かに言える${up ? '勝因' : '敗因'}はまだ見つかっていません。局数が増えると分かってきます。いまの数字は下の内訳にあります。</p></li>`;
}

// ---------- people against kdens ----------
const clip = (x, d = 0) => x.lo == null ? '' : `${pc(Math.max(0, x.lo), d)}〜${pc(Math.min(1, x.hi), d)}`;
/** Who is stronger, in one glance. */
function aiTop(V) {
  const S = V.strength, A = V.ai, x = V.peer?.x, me = V.who || '人', p = x ? phi(x.est / x.sd) : A?.chance; if (p == null) return A ? '' : WAIT;
  const a = Math.round(p * 100), all = A?.people ?? [], up = all.filter(q => q.p >= 0.975).length, down = all.filter(q => q.p <= 0.025).length;
  return `<svg class="odds" aria-hidden="true"><rect class="fnew" width="${a}%" height="14" rx="3"/><rect class="fback" x="${a}%" width="${100 - a}%" height="14" rx="3"/></svg>`
    + `<div class="key"><span><i class="new"></i>${me}の方が強い確率 <b>${a < 1 ? '1%未満' : a > 99 ? '99%以上' : a + '%'}</b></span><span><i class="back"></i>kdensの方が強い確率 <b>${a < 1 ? '99%以上' : a > 99 ? '1%未満' : 100 - a + '%'}</b></span></div>`
    + (V.who || !A ? '' : tiles([tile('kdensより強い人の割合', A.share ? pc(A.share.est, 0) : '–', A.share ? `推定。95%の範囲 ${clip(A.share)}` : '5局以上打った人が10人になると計算'), tile('強いと言える人', up + '人', `${all.length}人中。確率97.5%以上`), tile('弱いと言える人', down + '人', `${all.length}人中。確率97.5%以上`)]));
}
/** The same question asked in several ways. */
function aiWays(V) {
  const A = V.ai; if (!A) return WAIT; const me = V.who || '人', W = A.walls, c = V.weak?.cost?.total, o = [];
  if (W?.diff != null) o.push({ name: '同じ牌山での直接対決', sub: `${me} ${sg(W.me)}点、kdens ${sg(W.ai)}点`, est: W.diff, lo: W.lo ?? undefined, hi: W.hi ?? undefined });
  if (c?.me != null) o.push({ name: '判断だけの比較', sub: 'kdensと違う手による損得', est: -c.me, lo: c.lo == null ? undefined : -c.hi, hi: c.hi == null ? undefined : -c.lo });
  return (o.length ? forest(o, 1, '点') : small('検討済みの対局がまだありません。')) + (V.weak ? '' : small('判断の分は分析中…')) + (W ? `<p>同じ牌山・同じ席で${W.n}局を打ち比べると、${me}の点が上だったのは<b>${W.up}局</b>、kdensが上だったのは<b>${W.n - W.up - W.same}局</b>、同点は${W.same}局です。</p>` + small('1局の大きさが違うので、上だった局数が少なくても点数では勝っていることがあります。') : '') + small('1局あたりの点で、右ほど人の勝ちです。「同じ牌山での直接対決」は、その人の席にkdensが座って同じ牌山を打った場合との差です。「判断だけの比較」は、手の良し悪しをkdens側の計算で測るので、kdensに有利に出やすい見方です。');
}
function aiFar(V) {
  const A = V.ai; if (!A) return WAIT; const n = x => `${num(x.n)}局${x.n >= 16 ? `<small>${x.n / 16}一荘</small>` : ''}`, me = V.who || '人';
  return (A.ahead.length ? grid(['長さ', '回数', 'kdensより上', '95%の範囲'], A.ahead.map(x => [LEN[x.len], num(x.n), pc(x.diff, 0), x.n < 10 ? '回数不足' : clip(x)])) + small(`最後まで打った対局で、同じ卓のkdens 1人ずつと点を比べた結果です(同点は半分)。50%なら互角です。`) : small('最後まで打った対局がまだありません。'))
    + (A.far ? `<h3>いまの推定の強さで打ち続けたら</h3>` + grid(['局数', 'kdensより上', '95%の範囲'], A.far.map(x => [n(x), pc(x.est, 0), clip(x)])) + small(`${me}が、同じ卓のkdens 1人より点が上になる確率です。1局だけでは強さの差はほとんど出ず、たくさん打つほど強い方が上になります。範囲は、強さの推定の誤差から来るものです。`) : '');
}
const aiPeople = V => { const A = V.ai; if (!A) return WAIT; if (!A.people?.length) return small('5局以上打った人が2人になると表示します。'); const row = x => ({ name: V.names.get(x.id), to: V.names.get(x.id) + '-power', sub: `${x.n}局`, est: x.est, lo: x.lo, hi: x.hi, text: `${pc(x.p, 0)}<small>${sg(x.est)}点</small>` }), l = A.people; return forest(l.slice(0, 15).map(row), 1, '点') + (l.length > 15 ? `<details class="cut"><summary>残りの${l.length - 15}人</summary>${forest(l.slice(15, 200).map(row), 1, '点')}</details>` : '') + small('右の%は、その人がkdensより強い確率です。点は1局あたりで、牌の運と局数の少なさを差し引いてあります。0がkdensと互角です。'); };

// ---------- pages ----------
const count = (V, d) => { const by = new Map(); for (const h of V.hs) { const k = dayOf(h.at), x = by.get(k) ?? [0, new Set()]; x[0]++; x[1].add(h.player); by.set(k, x); } return d.map(x => ({ day: x.day, n: by.get(x.day)?.[0] ?? 0, fresh: 0, p: by.get(x.day)?.[1].size ?? 0 })); };
export const pages = {
  top(V) {
    if (!V.hs) return WAIT; const d = V.daily, now = d.at(-1), tot = d.reduce((t, x) => t + x.n, 0), hs = V.hs;
    return undone(V) + tiles([tile('今日の訪問', num(now.n) + '台', `うち初めて${now.fresh}台`), tile('訪問の合計', num(tot) + '台', `1日平均${(tot / d.length).toFixed(1)}台`), tile('打った人', num(new Set(hs.map(h => h.player)).size) + '人', '同意した人だけ'), tile('集まった対局', num(hs.length) + '局', `検討済み${num(hs.filter(h => h.an).length)}局${V.old ? `(推定値の更新待ち${num(V.old)}局)` : ''}`)])
      + sec('いま言えること', '', findings(V) + small(`見出しを押すと、くわしいページに移ります。${go('method', '判定のしかた')}`)) + sec('1人ずつ見る', '', peopleLinks(V)) + (V.strength ? trust(V) : '');
  },
  visits(V) {
    if (!V.hs) return WAIT; const d = V.daily, hs = V.hs, g = count(V, d), by = new Map(g.map(x => [x.day, x])), K = back(hs, V.today), L = K.list, a7 = L.find(x => x.d === 7), a30 = L.find(x => x.d === 30), H = habit(hs, Date.now()), rg = x => x ? `95%の範囲 ${pc(x.lo, 0)}〜${pc(x.hi, 0)}` : 'まだ計算できません';
    return sec('日ごとの訪問', weekText(V), legend('初めて', '2回目以降') + fig('fv', '日ごとに訪れた端末の数', e => columns(e, d, q => `${q.day} ${q.n}台(初めて ${q.fresh}、2回目以降 ${q.n - q.fresh})`)), grid(['日', '訪問', '初めて', '2回目以降', '打った人', '対局'], d.slice(-60).reverse().map(x => [x.day, x.n, x.fresh, x.n - x.fresh, by.get(x.day)?.p ?? 0, by.get(x.day)?.n ?? 0])) + small('同じ端末は1日1回だけ数えます。ブラウザのデータを消した人や別の端末は、初めてとして数えます。増減は今日を除く丸1日どうしで比べ、日ごとのばらつきの大きさも計算に入れています。日付は日本時間です。'))
      + sec('日ごとの対局', `${d.length}日間で${num(hs.length)}局、1日平均${(hs.length / d.length).toFixed(1)}局です。`, fig('fh', '日ごとの対局数', e => columns(e, g, q => `${q.day} ${q.n}局(${q.p}人)`)))
      + sec('また打ちに来ているか', '', tiles([tile('7日以内にまた打つ割合', pc(a7?.r, 0), rg(a7)), tile('30日以内にまた打つ割合', pc(a30?.r, 0), rg(a30))]) + (L.length > 2 ? fig('fk', '最初の対局からの日数と、また打った人の割合', e => lines(e, { x: L.map(x => x.d), me: L.map(x => x.r * 100), lo: L.map(x => x.lo * 100), hi: L.map(x => x.hi * 100), unit: '%', say: i => `${L[i].d}日以内: ${pc(L[i].r, 0)}(95%の範囲 ${pc(L[i].lo, 0)}〜${pc(L[i].hi, 0)}、対象${L[i].left}人)` })) : '') + small(`横は最初に打った日からの日数です。まだ日数がたっていない人の分も正しく扱う方法(カプラン・マイヤー法)で計算しています。対象は同意した${K.k}人です。`))
      + sec('打ち方の長さ', '', tiles([tile('1日に打つ局数', H.mid == null ? '–' : H.mid + '局', H.top == null ? '' : `真ん中の人。多い人(上位1割)は${H.top}局以上`), tile('最後まで打った割合', pc(H.done.r, 0), H.done.n ? `${H.done.n}回中${H.done.k}回` : 'まだありません')]) + grid(['対局の長さ', '局数', '割合'], LENS.map((n, i) => n === 4 && !H.lens[i] ? null : [LEN[n], num(H.lens[i]), pc(hs.length ? H.lens[i] / hs.length : null, 0)]).filter(Boolean)))
      + (hs.length ? sec('よく打たれる時間', '色が明るいほど対局が多い時間です(日本時間、3時間ごと)。', heat(hs)) : '');
  },
  power(V) {
    const S = V.strength; if (!S) return WAIT; if (!S.n) return NONE;
    const L = S.learn[0], P = S.path, pl = V.places, K = V.links, rows = [{ name: '実際の点数', est: S.raw.diff, lo: S.raw.lo, hi: S.raw.hi }, { name: '牌の運を除いた点数', sub: `検討済み${S.reviewed}局で補正`, est: S.adj.diff, lo: S.adj.lo, hi: S.adj.hi }];
    if (S.head?.kind === 'people') rows.push({ name: '平均的なプレイヤー', sub: '打つ量の多い人に偏らない', est: S.head.mean, lo: S.head.lo, hi: S.head.hi });
    if (V.peer?.x) rows.push({ name: '実力の推定', sub: '少ない局数の分、全体の平均に寄せた値', est: V.peer.x.est, lo: V.peer.x.est - 1.96 * V.peer.x.sd, hi: V.peer.x.est + 1.96 * V.peer.x.sd });
    return few(S.U, V.who) + sec(`${V.who || '人'}とkdens、どちらが強いか`, power(V), aiTop(V)) + sec('kdensと比べた強さ', '', forest(rows, 1, '点') + small(`1局あたりの点で、0がkdensと互角です。${BAND}「牌の運を除いた点数」は、同じ牌山の同じ席をkdensが打った結果を使い、牌の良し悪しの分を差し引いたものです。`))
      + sec('別の測り方でも確かめる', '', aiWays(V)) + sec('kdensより上になる割合', '', aiFar(V)) + (V.who ? '' : sec('1人ずつ、kdensと比べる', '', aiPeople(V)))
      + (V.ai?.split ? sec('kdensとの点差の内訳', partText(V.ai.split, V.who || '人', 'kdens'), partChart(V.ai.split, V.who || '人', 'kdens'), partTable(V.ai.split, V.who || '人', 'kdens')) : '')
      + (P.length > 2 ? sec('推定の移り変わり', '局数が増えると、帯が狭くなって本当の強さに近づきます。', fig('fp', '局数と強さの推定', e => lines(e, { x: P.map(x => x.n), me: P.map(x => x.est), lo: P.map(x => x.lo), hi: P.map(x => x.hi), cut: Math.floor(P.length / 3), unit: '', say: i => `${P[i].n}局の時点: 1局あたり${sg(P[i].est)}点(${sg(P[i].lo)}〜${sg(P[i].hi)})` })) + small('この帯は、途中のどの時点で見ても95%の確かさが保たれる広めの範囲です。帯が0の線から離れたら、そこで結論を出してかまいません。')) : '')
      + (S.head?.se ? sec('あと何局で判定できるか', '', grid(['本当の差(1局あたり)', '必要な局数(合計)', 'いまの達成度'], [1, 2, 3, 5].map(d => { const n = need(S.adj.se ?? S.head.se, S.n, d); return [d + '点', '約' + num(round(n)), pc(Math.min(1, S.n / n), 0)]; })) + small('本当にその大きさの差があるとき、8割の確率で見つけられる局数の目安です。')) : '')
      + sec('点差が生まれた所', top2(S.flow).length ? '' : 'どこで差が付いたかは、まだ分かりません。', forest(S.flow.map(x => ({ name: x.name, est: x.diff, lo: x.lo, hi: x.hi, level: x.level })), 1, '点'), grid(['内訳', V.who || 'プレイヤー', 'kdens', '差', '補正後のp値'], S.flow.map(x => [x.name, sg(x.me), sg(x.ai), sg(x.diff), pv(x.adj)])) + small('1局あたりの点です。全部を足すと、実際の点数のkdensとの差になります。'))
      + sec('1局の点数の散らばり', '', bars(S.spread.map(x => ({ name: x.name, a: x.me / S.n, b: x.ai / S.n / 3, ta: pc(x.me / S.n), tb: pc(x.ai / S.n / 3) })), V.who || 'プレイヤー'))
      + sec('打つほど強くなっているか', L.diff == null ? V.who ? '1人だけでは運と区別できないので、全員のページでだけ判定します。' : '15局以上打った人が8人になると判定できます。' : `局数が2倍になるごとに、1局あたり${sg(L.diff)}点変わっています(95%の範囲 ${sg(L.lo)}〜${sg(L.hi)})。${L.level === 'sure' || L.level === 'hint' ? `<b>${L.diff > 0 ? '上達している' : '下がっている'}ようです。</b>${badge(L.level)}` : '上達しているとも、していないとも、まだ言えません。'}`)
      + (V.who ? '' : sec('強さと結び付いている打ち方', !K ? '分析中…' : K.list ? '' : `20局以上打った人が12人になると分析できます(いま${K.k}人)。`, K?.list ? forest(K.list.map(x => ({ name: x.name, sub: x.k + '人', est: x.r ?? null, level: x.level })), 2) + small('右ほど、その傾向が強い人ほど成績が良いという関係です。一緒に動いているだけで、原因とは限りません。同じ局の偶然で関係が出ないよう、別々の局の成績と比べています。') : ''))
      + sec('席・長さ・時間帯・曜日', top2(S.cuts).length ? '' : '成績がはっきり変わる条件は、見つかっていません。', S.cuts.map(c => `<details class="cut"><summary>${c.name}${badge(c.level)}</summary>${forest(c.rows.map(x => ({ name: x.name, sub: `${x.n}局`, est: x.diff ?? null, lo: x.lo, hi: x.hi, text: x.diff == null ? '–' : undefined })), 1, '点')}${small(`同じ人の中で比べた差です。補正後のp値 ${pv(c.adj)}。${c.p == null ? '10局以上の区分が2つ以上必要です。' : ''}`)}</details>`).join(''))
      + (pl?.n ? sec('最終順位(1局だけの対局を除く)', `最後まで打った${pl.n}回の平均順位は<b>${pl.rank.mean.toFixed(2)}位</b>です(互角なら2.5位)。`, grid(['順位', '回数', '割合', '95%の範囲'], pl.list.map((w, i) => [`${i + 1}位`, w.k, pc(w.r), `${pc(w.lo, 0)}〜${pc(w.hi, 0)}`]))) : '');
  },
  style(V) {
    const S = V.style; if (!S) return WAIT; if (!V.hs.length) return NONE; const t = top2(S.list), W = V.who || 'プレイヤー', P = (id, label, a) => { const x = Array.from({ length: 20 }, (_, i) => i + 1); return legend(W, 'kdens') + fig(id, label, e => lines(e, { x, me: [...a[0]].slice(1), ai: [...a[1]].slice(1), unit: '%', marks: [1, 5, 10, 15, 20], start: 9, say: i => `${i + 1}巡目まで: ${W} ${a[0][i + 1].toFixed(1)}%、kdens ${a[1][i + 1].toFixed(1)}%` })); };
    return few(S.U, V.who) + sec('kdensとの違い', t.length ? '' : 'kdensとの違いは、まだ見つかっていません。', (t.length ? `<ul>${t.map(x => `<li>${says(x)}</li>`).join('')}</ul>` : '') + sorted(S.list.map(x => styleRow(x, 'kdens')), l => forest(l, 0, '%')) + small(`グラフは、kdensより何%多いか・少ないかです。${BAND}`), styleTable(S.list, W, 'kdens') + small(`同じ卓のkdens 3人と比べています。誤差は${S.U.many ? '人ごと' : '局ごと'}にまとめています。`))
      + (V.who ? sec('ほかのプレイヤーとの違い', '', V.versus ? V.rest.length ? styleRows(V.versus, 'ほか') : small('ほかの人のデータがまだありません。') : WAIT, V.versus ? styleTable(V.versus.map(x => ({ ...x, need: null })), W, 'ほかの人') : '') : '')
      + (([say, body, more]) => sec('副露', say, body, more, 'くわしい内訳'))(callParts(S.calls, W, S.list))
      + sec('聴牌までの速さ', 'その巡目までに聴牌した局の割合です。', P('fr', '聴牌までの速さ', S.ready)) + sec('和了までの速さ', 'その巡目までに和了した局の割合です。', P('fw', '和了までの速さ', S.win))
      + (([say, body, more]) => sec('待ち枚数と和了率', say, body, more))(waitParts(S.waits, W));
  },
  fans(V) {
    const F = V.fans, W = V.who || 'プレイヤー'; if (!F) return WAIT; if (!F.W && !F.V) return NONE; const t = top2(F.list), big = F.list.filter(x => x.pt >= 6), low = F.list.filter(x => x.pt < 6), cut = l => bars(l.slice(0, 12).map(fanRow), W) + (l.length > 12 ? `<details><summary>残りの役(${l.length - 12})</summary>${bars(l.slice(12).map(fanRow), W)}</details>` : '');
    return few(F.U, V.who) + sec('和了したときの役', t.length ? '' : 'kdensとの違いは、まだ見つかっていません。', (t.length ? `<ul>${t.map(x => `<li><b>${x.name}</b>がkdensより${x.me > x.ai ? '多い' : '少ない'}(${pc(x.me)}、kdensは${pc(x.ai)})${badge(x.level)}</li>`).join('')}</ul>` : '') + '<h3>6番以上の役</h3>' + cut(big) + '<h3>6番未満の役</h3>' + cut(low) + small(`${W}の全${F.W}和了と、kdens 3人の全${F.V}和了のうち、その役が付いた割合です。複数の役が付くので、足すと100%を超えます。`),
      grid(['役', '番', W, '回数', 'kdens', '回数', '補正後のp値'], F.list.map(x => [x.name, x.pt, pc(x.me), x.a, pc(x.ai), x.b, pv(x.adj)])))
      + sec('和了の大きさ', '', bars(F.bands.map(b => ({ name: b.b > 99 ? b.a + '番以上' : `${b.a}〜${b.b}番`, a: F.W ? b.me / F.W : 0, b: F.V ? b.ai / F.V : 0, ta: F.W ? pc(b.me / F.W) : '–', tb: F.V ? pc(b.ai / F.V) : '–' })), W));
  },
  weak(V) {
    const w = V.weak; if (!w) return WAIT; if (!w.n) return '<p class="soft">検討済みの対局が、まだありません。</p>';
    const H = top2(w.habits), L = w.learn[0], C = w.cost, S = k => w.spots.filter(x => x.kind === k && x.diff != null).sort((a, b) => a.diff - b.diff).map(x => ({ name: x.name, sub: `${num(x.n)}手`, est: x.p == null ? null : x.diff * 100, lo: x.lo == null ? null : x.lo * 100, hi: x.hi == null ? null : x.hi * 100, text: x.p == null ? '–' : undefined, level: x.level }));
    return (w.many || V.who ? '' : `<p class="warn">偏りのない15人以上のデータになるまでは、打っている${w.k}人についての結果です。</p>`)
      + sec('kdensと違う手での損得', costText(C), small(`検討済み${num(C.n)}局で、kdensと違う手が${num(C.all)}回ありました。その種類ごとの損得を、100局あたりの点にしています。押すと実際の場面が出ます。`) + (C.total.me == null ? '' : ledger(C, lossCases(V)) + '<h3>場面別</h3>' + forest(C.list.map(x => ({ name: x.name, level: x.level, est: -x.me * 100, lo: -x.hi * 100, hi: -x.lo * 100 })), 0, '点')) + small('左ほど損です。損得は、選んだ手とkdensの本命の手の期待点の差(アプリの推定)です。1つの手は1つの種類にだけ数えるので、足すと合計になります。1手ごとの推定は誤差が大きい(約8点)ので、種類ごとの合計を見てください。95%の範囲には、推定そのものの偏りの不確かさも含めています。'),
        grid(['種類', '回数', '1回あたり', '100局あたり', '95%の範囲', '補正後のp値'], C.kinds.filter(x => x.me != null && x.each != null).map(x => [x.name, x.times, sg(-x.each), sg(-x.me * 100, 0), `${sg(-x.hi * 100, 0)}〜${sg(-x.lo * 100, 0)}`, pv(x.adj)])))
      + sec('よくある癖', H.length ? '' : 'はっきりした癖は、まだ見つかっていません。', H.length ? `<ul class="says">${H.map(x => `<li><b>${x.name}</b>${badge(x.level)}<p>${x.n}回(逆は${x.other}回)</p>${x.tip ? `<p class="soft">${x.tip}</p>` : ''}${casesOf(V, x.cases)}</li>`).join('')}</ul>` : '', grid(['癖', '回数', '逆の回数', 'p値'], [...w.habits].sort((a, b) => a.p - b.p).map(x => [x.name, x.n, x.other, pv(x.p)])) + small('kdensと違う手を選んだ場面で、どちらに偏っているかです。似た癖は一番はっきりしたものにまとめています。'))
      + sec('得意・苦手な局面', `kdensと同じ手を選んだ割合は、全体で<b>${pc(w.same)}</b>です(${num(w.moves)}手)。`, '<h3>打牌</h3>' + sorted(S(0), l => forest(l, 1, 'pt')) + '<h3>鳴きの判断</h3>' + sorted(S(1), l => forest(l, 1, 'pt')) + small(`左ほど苦手、右ほど得意です。難しい場面ほど一致しにくいので、同じ難しさのほかの場面と比べた差(ポイント)で見ています。kdensと違う手がすべて悪い手とは限りません。最近の検討済み${num(w.n)}局(最大${num(DEEP)}局)が対象です。`),
        grid(['局面', '手数', '一致率', '同じ難しさのほかの場面', '差', '補正後のp値'], w.spots.filter(x => x.n).map(x => [x.name, num(x.n), pc(x.same), pc(x.expect), x.diff == null ? '–' : sg(x.diff * 100), pv(x.adj)])))
      + (V.who ? '' : sec('打つほどkdensに近づいているか', L.diff == null ? '15局以上検討した人が8人になると判定できます。' : `局数が2倍になるごとに、一致率は${sg(L.diff * 100, 2)}ポイント変わっています(95%の範囲 ${sg(L.lo * 100, 2)}〜${sg(L.hi * 100, 2)})。${L.level === 'sure' || L.level === 'hint' ? `<b>${L.diff > 0 ? '近づいている' : '離れている'}ようです。</b>${badge(L.level)}` : '変化があるとは、まだ言えません。'}`));
  },
  people(V) {
    const T = V.table ?? V.quick; if (!T) return WAIT; if (!T.length) return NONE; const nm = id => V.names.get(id), rt = w => `${pc(w.r)}<small>${pc(w.lo, 0)}〜${pc(w.hi, 0)}</small>`;
    return sec('1人ずつの成績', '名前を押すとその人のページへ、見出しを押すと並べ替えます。', grid(['人', '局数', '1局平均', '実力の推定', '和了率', '放銃率', '和了の番数', '副露率', '平均副露数', 'kdensとの一致率', '日数', '最初の日', '最後の日'], T.slice(0, 200).map(p => [go(nm(p.id), nm(p.id)), p.n, sg(p.avg), p.est == null ? '–' : `${sg(p.est)}<small>${sg(p.est - 1.96 * p.sd)}〜${sg(p.est + 1.96 * p.sd)}</small>`, rt(p.win), rt(p.lose), p.fan == null ? '–' : p.fan.toFixed(1), rt(p.open), p.melds.toFixed(2), p.agree === undefined ? '…' : pc(p.agree), p.days, p.first, p.last]), 'sort') + small('名前を設定していない人は、「P」と、最初に打った順の番号で出します。同じ名前の人がいるときは、番号も付けます。小さい字は95%の範囲です。') + '<button data-csv="1">対局の一覧をCSVで保存</button>')
      + sec('最近の対局', '日時を押すと、その局のくわしいページに移ります。', handRows(V, [...V.hs].reverse().slice(0, 50)));
  },
  rank(V) {
    const sk = V.strength?.sk, K = V.ranks; if (!V.strength || sk && !(K && V.chances)) return WAIT; if (!sk) return '<p class="soft">5局以上打った人が2人になると表示されます。</p>'; const nm = id => V.names.get(id), L = sk.list, C = V.chances, best = [...K].sort((a, b) => b[1].first - a[1].first)[0], far = Math.max(...[...K.values()].map(x => x.hi - x.lo)), ten = L.slice(0, 10), c = L.length, sure = []; for (let i = 0; i < Math.min(c, 60); i++) for (let j = i + 1; j < Math.min(c, 60); j++) { const q = C[i][j]; if (q >= 0.99 || q <= 0.01) sure.push([i, j]); }
    return sec('強さの順位', `1位の可能性が一番高いのは<b>${nm(best[0])}</b>です(確率${pc(best[1].first, 0)})。${best[1].first < 0.5 ? '半分に届かないので、1位はまだ決まっていません。' : ''}`, forest(L.slice(0, 30).map(p => { const r = K.get(p.id); return { name: nm(p.id), to: nm(p.id), sub: `${p.n}局、${r.lo === r.hi ? r.lo : `${r.lo}〜${r.hi}`}位`, est: p.est, lo: p.est - 1.96 * p.sd, hi: p.est + 1.96 * p.sd }; }), 1, '点') + small(`1局あたりの実力の推定で、0がkdensと互角です。名前の下は、95%の確かさで言える順位の幅です。${far > c / 2 ? '幅が広いうちは、並び順を信用しないでください。' : ''}${c > 30 ? '上位30人までのグラフです。' : ''}`),
        grid(['人', '局数', '実力の推定', '順位の幅', '平均順位', '1位の確率', 'kdensより強い確率'], L.slice(0, 200).map(p => { const r = K.get(p.id); return [go(nm(p.id), nm(p.id)), p.n, sg(p.est), `${r.lo}〜${r.hi}位`, r.avg.toFixed(1), pc(r.first, 0), pc(phi(p.est / p.sd), 0)]; }), 'sort') + small('実力と順位の幅は、いまの成績と矛盾しない「ありえる実力」を何千通りも作り、そのたびに順位を付けて数えたものです。'))
      + sec('実力の散らばり', `人による実力の差(標準偏差)は、1局あたり約<b>${sk.tau.toFixed(1)}点</b>と推定されます(95%の範囲 ${sk.lo.toFixed(1)}〜${sk.hi.toFixed(1)}点)。`, small(`1局ごとの運による散らばりは約${sk.sd.toFixed(0)}点あり、実力の差よりずっと大きいので、少ない局数の成績はほとんど運です。`))
      + sec('どちらが強いかの確率', '左の人が上の人より強い確率(%)です。数字を押すと、2人のくわしい比較に移ります。', `<div class="scroll" tabindex="0"><table class="heat odd"><thead><tr><th></th>${ten.map(p => `<th>${nm(p.id)}</th>`).join('')}</tr></thead><tbody>${ten.map((p, i) => `<tr><th>${nm(p.id)}</th>${ten.map((q, j) => { if (p === q) return '<td>–</td>'; const x = C[i][j]; return `<td class="${x >= 0.95 ? 'w2' : x >= 0.8 ? 'w1' : x <= 0.05 ? 'l2' : x <= 0.2 ? 'l1' : 'h0'}"><a href="#duel-${nm(p.id)}-${nm(q.id)}">${x > 0.995 ? '99+' : x < 0.005 ? '0+' : Math.round(x * 100)}</a></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>` + small(`青は左の人が強そう、茶色は上の人が強そうな組で、濃い色は95%以上です。${c > 10 ? '推定の上位10人だけです。' : ''}99%以上の確かさで差があると言える組は${sure.length}組あります。`));
  },
  differ(V) {
    const X = V.vary; if (!X) return WAIT; if (!X.list.length) return '<p class="soft">10局以上打った人が3人、合わせて60局になると分析できます。</p>'; const t = top2(X.list), nm = id => V.names.get(id), u = (x, y) => x.kind === 'r' ? pc(y) : x.unit ? sg(y) + x.unit : y.toFixed(x.d), w = x => x.kind === 'r' ? (x.spread * 100).toFixed(1) + 'ポイント' : x.spread.toFixed(Math.max(1, x.d)) + (x.unit ?? '');
    const one = x => `<details class="cut"><summary><span>${x.name}${badge(x.level)}<small>平均 ${u(x, x.avg)}、${x.spread > 0 ? '人による差 ±' + w(x) : '人による差は見えない'}</small></span></summary>${forest([...x.list].sort((a, b) => b.raw - a.raw).slice(0, 30).map(p => { const k = x.kind === 'r' ? 100 : 1; return { name: nm(p.id), to: nm(p.id) + '-style', est: (p.raw - x.avg) * k, lo: (p.lo - x.avg) * k, hi: (p.hi - x.avg) * k, text: `${u(x, p.raw)}<small>推定 ${u(x, p.est)}</small>` }; }), x.d, x.kind === 'r' ? 'pt' : x.unit ?? '')}</details>`;
    const rest = X.list.filter(x => !t.includes(x));
    return sec('人によって違う所', t.length ? t.some(x => x.level === 'sure') ? '偶然では説明できない差が、人によってある項目です。' : 'いま見る限り、人によって差がありそうな項目です。' : `${X.k}人の差は、どの項目もまだ偶然で説明できる範囲です。`, t.map(one).join('')) + sec('まだ差が見えない項目', '', rest.map(one).join('') + small('押すと1人ずつの値が出ます。0の線が全員の平均、帯は95%の範囲です。「推定」は、少ない局数の分だけ平均に寄せた値で、その人の本当の値としてはこちらが当たりやすいです。「人による差」は、偶然のばらつきを取り除いた標準偏差です。'),
      grid(['項目', '平均', '人による差', 'p値', '補正後のp値'], X.list.map(x => [x.name, u(x, x.avg), x.spread > 0 ? w(x) : '0', pv(x.p), pv(x.adj)])) + small(`10局以上打った${X.k}人、${num(X.n)}局。全員の対局をまぜて配り直すことを何百〜何万回もくり返し、いまほど人の差が開く割合をp値にしています。`));
  },
  why(V) {
    const S = V.strength; if (!S) return WAIT; const l = standing(V.hs), nm = id => V.names.get(id); if (l.length < 2) return '<p class="soft">20局以上打った人が2人になると分析できます。</p>';
    const id = V.a ?? l[0].id, me = nm(id), sk = S.sk?.list ?? [], e = sk.find(x => x.id === id), place = sk.indexOf(e) + 1, able = sk.find(x => x.n >= 20), W = V.whys?.get(id), last = l.at(-1).id, all = people(V.hs).filter(p => p.l.length >= 5).sort((a, b) => +nm(a.id).slice(1) - +nm(b.id).slice(1)), chip = (x, t) => `<a href="#why-${nm(x)}" ${x === id ? 'aria-current="true"' : ''}>${t}<small>${nm(x)}</small></a>`;
    const head = `<p class="links chips">${chip(l[0].id, '一番勝っている人')}${chip(last, '一番負けている人')}${able && able.id !== l[0].id ? chip(able.id, '実力の推定が一番高い人') : ''}</p><div class="picks"><label><span class="small soft">ほかの人を選ぶ</span><select id="pw">${all.map(p => `<option ${p.id === id ? 'selected' : ''} value="${nm(p.id)}">${nm(p.id)}(${p.l.length}局)</option>`).join('')}</select></label></div>`;
    if (!W) return head + WAIT; const P = W.parts, up = P.raw.diff >= 0, H = new Map(V.hs.map(h => [h.id, h])), word = up ? '勝因' : '敗因', t = top2(W.ways), F = W.fans, big = F.list.filter(x => x.pt >= 6), fr = x => ({ name: x.name, sub: x.pt + '番', a: x.me ?? 0, b: x.ai ?? 0, ta: pc(x.me, 0), tb: pc(x.ai, 0), level: x.level });
    const hands = l => l.length ? grid(['対局', '結果', '点', '検討'], l.map(i => H.get(i)).filter(Boolean).map(h => [go('hand-' + h.id, jp(h.at).slice(5)), result(h) + (h.result.fans?.length ? `<small>${main2(h.result)}</small>` : ''), sg(h.result.scores[h.seat], 0), go(`hand-${h.id}@all`, '開く')])) : small('まだありません。');
    return head + (P.n < 20 ? `<p class="warn">${me}はまだ${P.n}局なので、要因の判定はできません。下の数字は目安です。</p>` : '')
      + sec(`${me}の${word}`, partText(P, me, 'ほかの人'), `<ul class="says">${reasons(W, me, up)}</ul>` + tiles([tile('1局平均の差', sg(P.raw.diff) + '点', 'ほかの人の平均との差'), tile('牌の運を除いた差', sg(P.fair.diff) + '点', P.fair.lo == null ? '' : `95%の範囲 ${sg(P.fair.lo)}〜${sg(P.fair.hi)}`), tile('実力の推定', e ? sg(e.est) + '点' : '–', e ? `kdensとの差。${sk.length}人中${place}位` : '5局以上で計算')]) + small(`「一番勝っている人・負けている人」は、20局以上打った人の、実際の1局平均で選んでいます。「実力の推定」は、牌の運と局数の少なさを差し引いた値です。`))
      + sec('点差の内訳', '全部を足すと、ほかの人との1局平均の差になります。', partChart(P, me, 'ほかの人'), partTable(P, me, 'ほかの人'))
      + sec('判断による差', '', choiceChart(V, W.choices, me, 'ほかの人'), choiceTable(W.choices, me, 'ほかの人'))
      + sec('打ち方の違い', t.length ? '' : `${me}とほかの人の打ち方の違いは、まだはっきりしません。`, (t.length ? `<ul>${t.map(x => `<li>${says(x, 'ほかの人')}</li>`).join('')}</ul>` : '') + styleRows(W.ways, 'ほか'), styleTable(W.ways.map(x => ({ ...x, need: null })), me, 'ほかの人'))
      + sec('和了した役の違い', top2(F.list).length ? '' : '役の違いは、まだはっきりしません。', F.a && F.b ? bars(big.slice(0, 10).map(fr), me, 'ほかの人') + small(`${me}の全${F.a}和了と、ほかの人の全${F.b}和了のうち、その役が付いた割合です(6番以上、多い順に10個まで)。`) : small('まだ和了がありません。'), grid(['役', '番', me, '回数', 'ほかの人', '回数', '補正後のp値'], F.list.map(x => [x.name, x.pt, pc(x.me), x.a, pc(x.ai), x.b, pv(x.adj)])))
      + sec('大きく動いた局', '', '<h3>大きい和了</h3>' + hands(W.won) + '<h3>大きい放銃</h3>' + hands(W.fed))
      + (V.splits?.length ? sec('全員の内訳', 'それぞれの人と、その人以外の平均との差です(1局あたりの点)。名前を押すと、その人の要因に移ります。', `<div class="scroll" tabindex="0"><table class="heat split6"><thead><tr><th></th>${['差の合計', ...PART, '判断'].map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${V.splits.map(x => `<tr><th><a href="#why-${nm(x.id)}">${nm(x.id)}</a><small>${x.n}局</small></th>${[x.raw, ...x.list, x.judged].map(v => `<td class="${v == null ? 'h0' : v >= 2 ? 'w2' : v >= 0.7 ? 'w1' : v <= -2 ? 'l2' : v <= -0.7 ? 'l1' : 'h0'}">${sg(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` + small('20局以上打った人を、実力の推定の順に並べています(40人まで)。青は得、茶色は損です。「判断」は検討の推定で、左の内訳とは別の見方なので足しません。1人ずつの数字には大きな誤差があるので、確かさは名前を押した先で見てください。')) : '')
      + small(`「ありそう」「はっきり」は、表の項目の数を考えに入れた判定です。「はっきり」は、選べる人の数(${W.times}人)と、何度も見ることも考えに入れています。${go('method', '判定のしかた')}`);
  },
  duel(V) {
    if (!V.hs) return WAIT; const l = people(V.hs), nm = id => V.names.get(id); if (l.length < 2) return '<p class="soft">2人以上のデータが集まると比べられます。</p>';
    const { a, b } = V, pick = (id, v, t) => `<label><span class="small soft">${t}</span><select id="${id}">${l.slice().sort((p, q) => +nm(p.id).slice(1) - +nm(q.id).slice(1)).map(p => `<option value="${nm(p.id)}" ${p.id === v ? 'selected' : ''}>${nm(p.id)}(${p.l.length}局)</option>`).join('')}</select></label>`, head = `<div class="picks">${pick('pa', a, '左の人')}<button id="swap" aria-label="左右を入れ替える">⇄</button>${pick('pb', b, '右の人')}</div>`;
    if (a === b) return head + '<p class="soft">違う2人を選んでください。</p>'; const X = V.duels?.get(a + b); if (!X) return head + WAIT; const A = nm(a), B = nm(b), D = X.duel, sk = V.strength.sk, of = id => sk?.list.find(x => x.id === id), row = (n, p) => ({ name: n, to: n, sub: p.n + '局', est: p.est, lo: p.est - 1.96 * p.sd, hi: p.est + 1.96 * p.sd });
    const c = D?.chance, top = c >= 0.5 ? A : B, q = Math.max(c, 1 - c), more = q > 0.999 ? '99.9%以上' : pc(q, 0), F = X.fans, big = F.list.filter(x => x.pt >= 6), t = top2(X.ways), fr = x => ({ name: x.name, sub: x.pt + '番', a: x.me ?? 0, b: x.ai ?? 0, ta: pc(x.me, 0), tb: pc(x.ai, 0), level: x.level }), sp = k => X.spots.filter(x => x.kind === k && x.p != null).map(x => ({ name: x.name, level: x.level, est: x.diff * 100, lo: x.lo * 100, hi: x.hi * 100, text: `${pc(x.sa, 0)}<small>${B} ${pc(x.sb, 0)}</small>` }));
    return head + sec('強さ', !D ? 'どちらかが5局未満なので、まだ比べられません。' : q >= 0.99 ? `<b>${top}の方が強い</b>と言えます(確率${more})。` : q >= 0.9 ? `<b>${top}の方が強そう</b>です(確率${more})。まだ確定とは言えません。` : `<b>どちらが強いかは、まだ分かりません。</b>${top}の方が強い確率は${more}です。`, D ? `<svg class="split" role="img" aria-label="${A}の方が強い確率 ${pc(c, 0)}"><rect class="fnew" width="${(c * 100).toFixed(1)}%" height="14" rx="3"/><rect class="fback" x="${(c * 100).toFixed(1)}%" width="${((1 - c) * 100).toFixed(1)}%" height="14" rx="3"/></svg><div class="ends"><span><i class="new"></i>${A} ${pc(c, 0)}</span><span>${B} ${pc(1 - c, 0)}<i class="back"></i></span></div>` + forest([row(A, of(a)), row(B, of(b)), { name: '2人の差', sub: `右ほど${A}が強い`, est: D.diff, lo: D.lo, hi: D.hi }], 1, '点') + small('1局あたりの点です。牌の運を除き、少ない局数の分だけ全体の平均に寄せてから比べています。') : '',
        X.each.length ? grid(['本当の差(1局あたり)', '1人あたり必要な局数'], X.each.map(([d, n]) => [d + '点', '約' + num(round(n)) + '局'])) + small('2人だけを比べて、8割の確率で差を見つけられる目安です。') : '', 'あと何局で決着するか')
      + (X.parts ? sec('点差の内訳', partText(X.parts, A, B), partChart(X.parts, A, B), partTable(X.parts, A, B)) + sec('判断による差', '', choiceChart(V, X.choices, A, B), choiceTable(X.choices, A, B)) : '')
      + sec('打ち方の違い', t.length ? '' : '2人の違いは、まだ見つかっていません。', (t.length ? `<ul>${t.map(x => `<li><b>${x.name}</b>は${A}の方が${x.diff > 0 ? '高い' : '低い'}(${val(x, x.me)}、${B}は${val(x, x.ai)})${badge(x.level)}</li>`).join('')}</ul>` : '') + styleRows(X.ways, B) + small(`グラフは、${A}が${B}より何%多いか・少ないかです。右の大きい数字が${A}です。`), styleTable(X.ways, A, B))
      + sec('和了したときの役', '', F.a && F.b ? bars(big.slice(0, 10).map(fr), A, B) + small(`${A}の全${F.a}和了と、${B}の全${F.b}和了のうち、その役が付いた割合です(6番以上、多い順に10個まで)。`) : small('どちらかにまだ和了がありません。'), grid(['役', '番', A, '回数', B, '回数', '補正後のp値'], F.list.map(x => [x.name, x.pt, pc(x.me), x.a, pc(x.ai), x.b, pv(x.adj)])))
      + sec('局面ごとのkdensとの一致率', sp(0).length || sp(1).length ? `右ほど、${A}の方がkdensに近い局面です。` : '検討済みが2人とも20局以上になると比べられます。', (sp(0).length ? '<h3>打牌</h3>' + sorted(sp(0), l => forest(l, 1, 'pt')) : '') + (sp(1).length ? '<h3>鳴きの判断</h3>' + sorted(sp(1), l => forest(l, 1, 'pt')) : '') + (sp(0).length ? small('当たった場面の難しさの違いを差し引いて比べています。') : ''))
      + small(`「はっきり」は、項目の数と、何度も見ることに加えて、選べる組み合わせの数(${num(X.times)}組)も考えた厳しい判定です。多くの組を見比べて、たまたま差の大きい組を選んでしまう間違いを防ぎます。`);
  },
  my_top(V) {
    const hs = V.hs; if (!hs) return WAIT; if (!hs.length) return NONE; const n = hs.length, S = V.strength, T = (V.table ?? V.quick)?.[0], an = hs.filter(h => h.an), x = V.peer?.x, list = V.peer?.S.sk?.list, place = x && list ? list.indexOf(x) + 1 : null, rt = (w, t) => w ? tile(t, pc(w.r), `95%の範囲 ${pc(w.lo, 0)}〜${pc(w.hi, 0)}`) : tile(t, '…');
    let a = 0, b = 0; const A = [0], B = [0]; for (const h of an) { A.push(a += h.result.scores[h.seat]); B.push(b += h.an.s ?? h.an.shadow?.result.scores[h.seat] ?? 0); }
    return sec(V.who + 'のまとめ', S ? power(V) : '分析中…', tiles([tile('打った局', num(n) + '局', `検討済み${num(an.length)}局`), tile('打った日', new Set(hs.map(h => dayOf(h.at))).size + '日', `${dayOf(hs[0].at).slice(5).replace('-', '/')}〜${dayOf(hs.at(-1).at).slice(5).replace('-', '/')}`), tile('1局平均', sg(hs.reduce((t, h) => t + h.result.scores[h.seat], 0) / n) + '点', '実際の点数'), tile('実力の推定', x ? sg(x.est) + '点' : S?.head ? sg(S.head.mean) + '点' : '–', x ? `${list.length}人中${place}位。kdensより強い確率${pc(phi(x.est / x.sd), 0)}` : S?.head ? `95%の範囲 ${sg(S.head.lo)}〜${sg(S.head.hi)}` : '20局以上で計算'), rt(T?.win, '和了率'), rt(T?.lose, '放銃率'), tile('kdensとの一致率', T && T.agree !== undefined ? pc(T.agree) : '…', '検討済みの手'), tile('判断による損得', V.weak ? V.weak.cost?.total.me == null ? '–' : sg(-V.weak.cost.total.me) + '点' : '…', '1局あたり、推定')]))
      + (an.length > 2 ? sec('点数の積み重ね', '同じ牌山・同じ席をkdensが打った場合と比べています。', legend(V.who, 'kdensが打った場合') + fig('fc', '点数の積み重ね', e => lines(e, { x: A.map((_, i) => i), me: A, ai: B, say: i => `${i}局目まで: ${V.who} ${sg(A[i], 0)}点、kdensなら ${sg(B[i], 0)}点` })) + small('検討済みの局だけです。線の上下のほとんどは運なので、強さの判定には上の文を見てください。')) : '')
      + sec('いま言えること', '', findings(V)) + sec('ほかのプレイヤーとの違い', V.versus && !top2(V.versus).length ? 'ほかの人との違いは、まだ見つかっていません。' : '', V.versus ? `<ul>${top2(V.versus).map(x => `<li>${says(x, 'ほかの人')}</li>`).join('')}</ul><p>${go(V.who + '-style', '打ち方のくわしい比較 ›')}</p>` : WAIT)
      + sec('打つ時間', '', heat(hs)) + sec('最近の対局', '', handRows(V, [...hs].reverse().slice(0, 10)) + `<p>${go(V.who + '-hands', `全部の対局(${n}局) ›`)}</p>`);
  },
  my_hands(V) { const hs = V.hs; if (!hs) return WAIT; const l = [...hs].reverse(); return undone(V) + sec(V.who + 'の対局', `新しい順に${num(l.length)}局です。日時を押すと、その局のくわしいページに移ります。`, handRows(V, l.slice(0, 100)) + Array.from({ length: Math.ceil(l.length / 100) - 1 }, (_, i) => `<details><summary>${(i + 1) * 100 + 1}〜${Math.min(l.length, (i + 2) * 100)}局目</summary>${handRows(V, l.slice((i + 1) * 100, (i + 2) * 100))}</details>`).join('') + '<button data-csv="1">この一覧をCSVで保存</button>'); },
  hand(V) {
    const h = V.all.find(x => x.id === V.id); if (!h) return '<p class="soft">この対局は見つかりません。</p>';
    const who = V.names.get(h.player), q = h.an ? spots(V.rules, h) : [], at = new Map(q.filter(x => !x.same).map(x => [x.k, x])), seen = []; let k = 0;
    const g = replay(V.rules, h, t => { const x = at.get(k++); if (x) seen.push({ x, hand: t.hands[h.seat].slice(), drawn: t.phase === 'self' ? t.drawn : null, cur: t.phase === 'self' ? null : t.cur, packs: t.packs[h.seat].map(p => ({ ...p })) }); }), r = h.result, mates = V.all.filter(x => x.match === h.match && x.player === h.player).sort((a, b) => a.no - b.no), i = mates.indexOf(h);
    const turned = t => `<i class="side">${pai(t)}</i>`, meld = (p, s) => {   // as on the table: the claimed tile lies sideways where it came from, an added one on top of it
      if (p.hidden) return `<span class="meld">${pais(Array(4).fill(p.tile))}<small>暗</small></span>`;
      const l = (p.t === 1 ? [p.tile - 1, p.tile, p.tile + 1].filter(x => x !== p.take) : Array(p.added ? 2 : p.t).fill(p.tile)).map(t => pai(t));
      l.splice([, 0, 1, l.length][(4 + s - p.from) % 4], 0, p.added ? `<span class="pile">${turned(p.take).repeat(2)}</span>` : turned(p.take)); return `<span class="meld">${l.join('')}</span>`; }, sort = l => [...l].sort((a, b) => a - b);
    const seat = j => { const s = (h.seat + j) % 4, l = g.hands[s].slice(), win = r.winner === s; if (win && r.type === 'tsumo') l.pop(); return `<div class="seat ${win ? 'won' : ''}"><h3>${WIND[s]}家 ${j ? 'kdens' : who}<b>${sg(r.scores[s], 0)}点</b></h3><div class="pais">${pais(sort(l))}${win ? pai(r.tile, 'hit') : ''}${g.packs[s].map(k => meld(k, s)).join('')}</div><div class="pais river">${g.rivers[s].map(d => pai(d.tile, (d.tsumogiri ? 'tg ' : '') + (d.taken == null ? '' : 'gone'))).join('')}</div></div>`; };
    const L = lost(V.rules, h);
    return sec(`${go(who, who)}の対局`, `${jp(h.at)}、${WIND[h.quan]}場${WIND[h.seat]}家、${h.len === 1 ? '1局だけの対局' : `${LEN[h.len]}の${h.no + 1}局目`}`, `<p class="big">${result(h)} <b>${sg(r.scores[h.seat], 0)}点</b>${h.an?.s != null ? `<small>同じ牌山でkdensが打つと ${sg(h.an.s, 0)}点</small>` : ''}</p><p class="links">${i > 0 ? go('hand-' + mates[i - 1].id, '‹ 前の局') : ''} ${i < mates.length - 1 ? go('hand-' + mates[i + 1].id, '次の局 ›') : ''}</p><p><a class="open" href="#hand-${h.id}@all">検討画面で開く</a></p>` + small('牌譜を1手ずつ再生し、全部の手の候補ごとの和了率・放銃率・鳴かれる確率・期待点を見られます。初めて開く局は、この端末のkdensが計算します。'))
      + sec('終わったときの卓', '', [0, 1, 2, 3].map(seat).join('') + small('上の段が手牌と鳴いた牌、下の段が捨て牌です。暗い牌はツモ切り、薄い牌は鳴かれたか、ロンされた牌です。'))
      + (r.fans?.length ? sec('和了の役', '', grid(['役', '番'], [...r.fans.map(([id, n]) => [FAN_JP[id] + (n > 1 ? ' ×' + n : ''), FAN_PT[id] * n]), ['<b>合計</b>', `<b>${r.fan}番</b>`]])) : '')
      + sec('kdensと違った判断', !h.an ? 'まだ検討されていない局です。' : q.length ? `${q.length}手のうち${q.length - seen.length}手が同じでした(一致率${pc((q.length - seen.length) / q.length, 0)})。違った手の期待点は、合計で${Math.abs(L).toFixed(1)}点の${L > 0 ? '損' : '得'}です(推定)。` : '比べられる判断がない局でした。', seen.map(({ x, hand, drawn, cur, packs }) => { const l = hand.slice(); if (drawn != null) l.splice(l.lastIndexOf(drawn), 1); return `<div class="seat"><h3>${x.turn + 1}巡目${x.kind ? `、${TILE_JP[cur]}を鳴くか` : ''}<b>${x.loss == null ? '' : (x.loss > 0 ? '損 ' : '得 ') + Math.abs(x.loss).toFixed(1) + '点'}</b></h3><p class="links small">${go(`hand-${h.id}@${x.k}`, 'この場面を検討画面で見る')}</p><div class="pais">${pais(sort(l))}${drawn != null ? pai(drawn, 'hit') : ''}${packs.map(k => meld(k, h.seat)).join('')}${cur != null ? '<small>捨てられた牌</small>' + pai(cur, 'hit') : ''}</div><p class="vs"><span>${who}: ${act(x.act)}</span><span>kdens: ${act(x.best)}</span><small>kdensが${who}の手を選ぶ確率 ${pc(x.p, 0)}、自分の手を選ぶ確率 ${pc(x.top, 0)}</small></p></div>`; }).join(''));
  },
  method() {
    return sec('判定の4段階', '', grid(['表示', '意味'], [['<span class="lv sure">はっきり</span>', '差があると言えます。たくさんの項目を比べても、何度この画面を見ても、間違える確率は5%以下になるよう作っています'], ['<span class="lv hint">ありそう</span>', 'いま見る限り差がありそうです。データが増えると消えることもあります'], ['<span class="lv same">ほぼ同じ</span>', '差があっても1割より小さいと言えます'], ['まだ分からない', 'データが足りないか、偶然で説明できる範囲です。「差がない」という意味ではありません']]).replace('class="scroll"', 'class="wrap"'))
      + sec('間違えないための工夫', '', `<ul><li><b>人ごとに数える</b>: 10人以上が偏りなく打っているときは、同じ人の対局を1つのまとまりとして誤差を出します。たくさん打つ人に結果が引っぱられるのを防ぎます。</li><li><b>比べる項目の多さ</b>: 20項目を比べれば、差がなくても1つくらいは「珍しい差」が出ます。その分を差し引いています(Holm法)。表のp値は補正後です。</li><li><b>何度も見ること</b>: データが増えるたびに見ていると、偶然の差にいつか当たります。「はっきり」には、いつ見ても確かさが保たれる判定を使っています(${KEEP}局前後で最も敏感)。</li><li><b>運を除く</b>: 同じ牌山・同じ席をkdensが打った結果を使い、牌の良し悪しの分を合計ます。</li><li><b>少ない局数の人</b>: 成績のほとんどが運なので、全体の平均に寄せて推定します。</li><li><b>人どうしの比較</b>: 順位は1つに決めず、ありえる幅で示します。2人の比較の「はっきり」は、選べる組み合わせの数も補正しています。</li><li><b>勝因・敗因</b>: 成績の良い人・悪い人を選んで見ると、運の良し悪しも一緒に選んでしまいます。「はっきり」は、選べる人の数だけ厳しくしています。差がないデータで一番の人・最下位の人を選んで確かめたところ、点差の内訳に「ありそう」が1つでも出たのは3〜4%、「はっきり」は0%でした(約3,900回)。</li><li><b>人とAI</b>: 「kdensより強い人の割合」は、打った人の強さの平均とばらつきから推定しています。強さの分かっている模擬データ1,200回で、95%の範囲に本当の割合が入ったのは95%でした。</li></ul>`)
      + sec('正しさの確認', '本当は差がないデータをコンピューターで作り、判定が間違える割合を確かめました。', grid(['差がないのに、47回見るうちに「差がある」と出た', '割合'], [['ふつうの判定(p値が5%未満)', '38〜46%'], ['このサイトの「はっきり」', '1〜4%']]).replace('class="scroll"', 'class="wrap"') + grid(['95%の範囲に本当の値が入った割合', ''], [['人ごとに数える(このサイト)', '94〜95%'], ['局だけで数える', '約87%'], ['2人の実力の差(人同士の比較)', '93〜99%'], ['順位の幅', '約99%']]).replace('class="scroll"', 'class="wrap"'))
      + sec('分からないこと', '', '<ul><li>同意しなかった人のことは分かりません。</li><li>名前を設定していない人は、「P」と番号で出します。だれなのかは分かりません。名前は本人が自由に付けたもので、同じ名前の別人もいます。端末を変えた人は別の人として数えます。</li><li>相手はいつもkdensなので、人間どうしの対局での強さとは違うことがあります。</li><li>「損した点」は、このアプリの推定した期待点をもとにしています。</li></ul>');
  },
};
function peopleLinks(V) {
  const l = people(V.hs); return l.length ? `<p class="links chips">${l.slice(0, 24).map(p => go(V.names.get(p.id), `${V.names.get(p.id)}<small>${p.l.length}局</small>`)).join('')}</p><p>${go('people', `全員の成績表(${l.length}人) ›`)}</p>` : NONE;
}
const phi = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), p = Math.exp(-z * z / 2) * 0.3989423 * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - p : p; };
export const sheets = {
  title: V => V.page === 'hand' ? '対局' : V.who ? `${V.who} ${V.MINE[V.page]}` : V.TABS[V.page] ?? V.FOLK[V.page],
  nav(V) {
    const a = (to, t, on) => `<a href="#${to}" ${on ? 'aria-current="page"' : ''}>${t}</a>`;
    if (V.page === 'hand') { const h = V.all.find(x => x.id === V.id), w = h && V.names.get(h.player); return `<p class="crumb">${go('', '概要')} ›${w ? ` ${go(w, w)} › ${go(w + '-hands', '対局')} ›` : ''} この局</p>`; }
    if (V.who) return `<p class="crumb">${go('', '概要')} › ${go('people', '人')} › <select id="who" aria-label="人を切り替える">${people(V.all).map(p => V.names.get(p.id)).sort((a, b) => a.slice(1) - b.slice(1)).map(n => `<option value="${n}" ${n === V.who ? 'selected' : ''}>${n}</option>`).join('')}</select> <a href="#duel-${V.who}-${rival(V)}">ほかの人と比べる</a> <a href="#why-${V.who}">勝因・敗因</a></p><div class="tabs">${Object.entries(V.MINE).map(([k, t]) => a(tie(V, k), t, k === V.page)).join('')}</div>`;
    return V.page === 'method' ? `<p class="crumb">${go('', '概要')} › 統計の方法</p>` : `<div class="tabs">${Object.entries(V.TABS).filter(([k]) => k !== 'method').map(([k, t]) => a(k === 'top' ? '' : k, t, k === V.page || k === 'people' && !!V.FOLK[V.page])).join('')}</div>${V.FOLK[V.page] ? `<div class="tabs subs">${Object.entries(V.FOLK).map(([k, t]) => a(k, t, k === V.page)).join('')}</div>` : ''}`;
  },
};
const rival = V => V.names.get(people(V.all).find(p => V.names.get(p.id) !== V.who)?.id) ?? V.who;
const order = { at: '', col: -1, up: false };
/** Tables one can put in order by pressing a heading; the order stays when the page brings new numbers. */
function sorting(V) {
  document.querySelectorAll('table.sort').forEach((T, i) => {
    const at = V.page + i, rows = [...T.tBodies[0].rows], read = (r, c) => { const t = /^#(P\d+)$/.exec(r.cells[c].querySelector('a')?.getAttribute('href'))?.[1] ?? r.cells[c].firstChild?.textContent.trim() ?? '', m = /[−-]?[\d,.]+/.exec(t.replaceAll('/', '').replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$1$2$3')); return m ? +m[0].replace('−', '-').replaceAll(',', '') : null; };
    const put = () => { [...T.tHead.rows[0].cells].forEach((h, c) => h.setAttribute('aria-sort', order.at === at && order.col === c ? order.up ? 'ascending' : 'descending' : 'none')); if (order.at === at) T.tBodies[0].append(...rows.map((r, k) => [r, read(r, order.col), k]).sort((a, b) => (a[1] == null) - (b[1] == null) || (order.up ? a[1] - b[1] : b[1] - a[1]) || a[2] - b[2]).map(x => x[0])); };
    [...T.tHead.rows[0].cells].forEach((h, c) => { const b = document.createElement('button'); b.textContent = h.textContent; h.replaceChildren(b); h.firstChild.onclick = () => { if (order.at === at && order.col === c) order.up = !order.up; else Object.assign(order, { at, col: c, up: c === 0 }); put(); }; }); put();
  });
}
/** After the HTML is in place: charts, which need the real width, and the download. */
let watch = null;
export function wire(V) {
  const l = draws.splice(0), go = () => { for (const [id, f] of l) { const e = document.getElementById(id); if (e?.clientWidth) f(e); } }; go();
  watch?.disconnect(); let w = innerWidth; watch = new ResizeObserver(() => { if (innerWidth !== w) { w = innerWidth; go(); } }); watch.observe(document.body);
  sorting(V); const E = id => document.getElementById(id), to = h => { location.hash = h; }; if (E('who')) E('who').onchange = e => to(e.target.value + (V.page === 'top' ? '' : '-' + V.page));
  if (E('pw')) E('pw').onchange = e => to('why-' + e.target.value);
  if (E('pa')) { const two = () => to(`duel-${E('pa').value}-${E('pb').value}`); E('pa').onchange = E('pb').onchange = two; E('swap').onclick = () => to(`duel-${E('pb').value}-${E('pa').value}`); }
  const b = document.querySelector('[data-csv]'); if (b) b.onclick = () => csv(V);
}
function csv(V) {
  const q = x => `"${String(x).replace(/"/g, '""')}"`, rows = [['日時(日本時間)', '番号', '名前', '対局', '局', '長さ', '場風', '席', '結果', '番数', '点', 'kdensが打った場合の点', '一致率', '判断で損した点', '役'], ...V.hs.map(h => { const r = h.result, [a, loss] = h.an ? V.sums?.get(h.id) ?? [rate(V.rules, h), lost(V.rules, h)] : [null, null]; return [jp(h.at), V.names.get(h.player), (V.nick.get(V.names.get(h.player)) ?? '').replace(/^[=+\-@\t]/, "'$&"), h.match, h.no + 1, h.len, WIND[h.quan], WIND[h.seat], result(h).split(' ')[0], r.fan ?? '', r.scores[h.seat], h.an?.s ?? '', a == null ? '' : a.toFixed(3), h.an ? loss.toFixed(1) : '', r.fans ? r.fans.map(f => FAN_JP[f[0]]).join('・') : '']; })];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `mcr-${V.who || 'all'}-${V.today}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
