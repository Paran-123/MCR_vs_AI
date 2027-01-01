// What the owner's site shows: one function per page, from the answers of report.js. Pages link to each other with #addresses (see owner.js).
// The page's rules forbid style="…" in HTML, so sizes are SVG attributes and tiles get their picture from owner.css.
import { decode, replay } from './engine.js?v=8b94e6cd';
import { spots } from './situ.js?v=8b94e6cd';
import { FAN_JP, FAN_PT, TILE_JP, WIND } from './tiles.js?v=8b94e6cd';
import { sg, pc, num, pv, LEVEL, badge, legend, forest, bars, sorted, top2, val, styleRow, round } from './view.js?v=8b94e6cd';
import { week, back, habit, need, people, KEEP, DEEP } from './report.js?v=8b94e6cd';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), DAY = 864e5;
const jp = at => new Date(at + 9 * 36e5).toISOString().slice(0, 16).replace('T', ' ').replaceAll('-', '/'), dayOf = at => new Date(at + 9 * 36e5).toISOString().slice(0, 10);

// ---------- pieces ----------
const go = (to, text, cls = '') => `<a href="#${to}" class="${cls}">${text}</a>`;
const tie = (V, page) => V.who ? V.who + (page === 'top' ? '' : '-' + page) : page === 'top' ? '' : page;   // a page of the same person, or of everybody
const sec = (title, lead, body = '', more = '', word = '数字の表') => `<section><h2>${title}</h2>${lead ? `<p class="lead">${lead}</p>` : ''}${body}${more ? `<details><summary>${word}</summary>${more}</details>` : ''}</section>`;
const grid = (head, rows) => `<div class="scroll" tabindex="0"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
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
const rate = (rules, h) => { const q = h.an ? spots(rules, h) : []; return q.length ? q.filter(x => x.same).length / q.length : null; };
const lost = (rules, h) => { const q = h.an ? spots(rules, h).filter(x => !x.same && x.loss != null) : []; return h.an ? q.reduce((t, x) => t + x.loss, 0) : null; };
const handRows = (V, l) => grid(['対局', ...(V.who ? [] : ['人']), '席', '結果', '点', '一致率', '判断の損'], l.map(h => [go('hand-' + h.id, jp(h.at).slice(5)), ...(V.who ? [] : [go(V.names.get(h.player), V.names.get(h.player))]), WIND[h.quan] + '場' + WIND[h.seat] + '家', result(h) + (h.result.fans?.length ? `<small>${main2(h.result)}</small>` : ''), sg(h.result.scores[h.seat], 0), pc(rate(V.rules, h), 0), h.an ? lost(V.rules, h).toFixed(1) : '–']));

// ---------- sentences ----------
const few = (U, who) => U.many || who ? '' : `<p class="warn">まだ${U.k}人分${U.k >= 10 ? 'で、少数の人に偏っている' : ''}なので、「この人たち」についての結果です。プレイヤー一般の傾向と言うには、10人以上が偏りなく打つ必要があります。</p>`;
function power(V) {
  const S = V.strength, h = V.who && V.peer?.x ? { kind: 'one', mean: V.peer.x.est, lo: V.peer.x.est - 1.96 * V.peer.x.sd, hi: V.peer.x.est + 1.96 * V.peer.x.sd, p: S.head?.p, look: S.head?.look } : S.head;
  if (!h) return S.n < 20 ? `強さの判定には20局以上必要です(いま${S.n}局)。` : '強さはまだ判定できません。';
  const w = h.kind === 'people' ? '平均的なプレイヤー' : V.who || `この${S.U.k}人`, r = `95%の範囲 ${sg(h.lo)}〜${sg(h.hi)}点`, side = h.mean < 0 ? '弱い' : '強い', far = `1局あたり${Math.abs(h.mean).toFixed(1)}点`;
  const out = h.lo > 0 || h.hi < 0; return out && h.look < 0.05 ? `${w}は、kdensより<b>${far}${side}</b>と言えます(${r})。` : out ? `${w}は、kdensより<b>${far}${side}ようです</b>(${r})。ただし、まだ確定とは言えません。` : `${w}とkdensの<b>どちらが強いかは、まだ分かりません</b>。推定は1局あたり${sg(h.mean)}点です(${r})。`;
}
const says = (x, than = 'kdens') => `<b>${x.name}</b>が${than}より${x.diff > 0 ? '高い' : '低い'}(${val(x, x.me)}、${than}は${val(x, x.ai)})${x.good ? (x.diff > 0) === (x.good > 0) ? '。良い点です' : '。直したい点です' : ''}${badge(x.level)}`;
function weekText(V) {
  const v = new Map(V.visits.map(x => [x.day, x.devices])), end = Date.parse(V.today), from = V.visits.length ? Date.parse(V.visits[0].day) : end, d = []; for (let t = from; t < end; t += DAY) d.push(v.get(new Date(t).toISOString().slice(0, 10)) ?? 0);
  const w = week(d); if (!w) return `増えているかの判定には、丸14日分の記録が必要です(いま${d.length}日分)。`;
  if (!w.ratio) return `直近7日は${w.a}台、その前の7日は${w.b}台です。増減の判定には、どちらも10台以上必要です。`;
  const p = x => sg((x - 1) * 100, 0) + '%'; return `直近7日は${w.a}台で、その前の7日(${w.b}台)から${p(w.ratio)}です。${w.p < 0.05 ? `<b>${w.ratio > 1 ? '増えている' : '減っている'}ようです</b>` : '増減があるとは言えません'}(95%の範囲 ${p(w.lo)}〜${p(w.hi)})。`;
}
const styleTable = (l, me, than) => grid(['項目', me, than, '差', '95%の範囲', '補正後のp値', '1割の差が分かる局数'], l.map(x => { const k = x.kind === 'r' ? 100 : 1, d = x.kind === 'r' ? 1 : x.d; return [x.name, val(x, x.me), val(x, x.ai), x.diff == null ? '–' : sg(x.diff * k, d), x.se && x.p != null ? `${sg(x.lo * k, d)}〜${sg(x.hi * k, d)}` : '–', pv(x.adj), x.need ? '約' + num(round(x.need)) : '–']; }));
const fanRow = x => ({ name: x.name, sub: x.pt + '番', a: x.me, b: x.ai, ta: pc(x.me), tb: pc(x.ai), level: x.level });
const casesOf = (V, l) => l.length ? `<div class="links small">実例: ${l.slice(0, 4).map(({ h, r }) => go('hand-' + h.id, `${jp(h.at).slice(5, 10)} ${r.turn + 1}巡目`)).join(' ')}</div>` : '';

const costText = C => C.total.lo > 0 ? `kdensと違う判断で、<b>1局あたり期待点を${C.total.me.toFixed(1)}点</b>損しています(アプリの推定、95%の範囲 ${C.total.lo.toFixed(1)}〜${C.total.hi.toFixed(1)}点)。` : `kdensと違う判断で損をしているとは、まだ言えません(1局あたり${sg(-C.total.me)}点、95%の範囲 ${sg(-C.total.hi)}〜${sg(-C.total.lo)}点)。`;
/** The findings of each page in a few words, each with a link to it. */
function findings(V) {
  const it = (page, name, body) => `<li><h3>${go(tie(V, page), name + ' ›')}</h3>${body}</li>`, list = (l, none) => l.length ? `<ul>${l.slice(0, 4).map(x => `<li>${x}</li>`).join('')}</ul>` : `<p>${none}</p>`, { strength: S, style: st, fans: f, weak: w } = V;
  return `<ul class="says">${V.who ? '' : it('visits', '訪問', `<p>${weekText(V)}</p>`)}${it('power', '強さ', S ? `<p>${power(V)}</p>` : WAIT)}
    ${it('style', '打ち方', st ? list(top2(st.list).map(x => says(x)), 'kdensとの違いは、まだ見つかっていません。') : WAIT)}
    ${it('fans', '役', f ? list(top2(f.list).map(x => `<b>${x.name}</b>の和了がkdensより${x.me > x.ai ? '多い' : '少ない'}(${pc(x.me)}、kdensは${pc(x.ai)})${badge(x.level)}`), 'kdensとの違いは、まだ見つかっていません。') : WAIT)}
    ${it('weak', '苦手と癖', w ? w.n ? (w.cost.total.me != null ? `<p>${costText(w.cost)}</p>` : '') + list([...top2(w.habits).map(x => `<b>${x.name}</b>(${x.n}回、逆は${x.other}回)${badge(x.level)}`), ...top2(w.spots).filter(x => x.diff < 0).map(x => `<b>${x.name}</b>が苦手${badge(x.level)}`)], 'はっきりした癖や苦手は、まだありません。') : '<p>検討済みの対局がまだありません。</p>' : WAIT)}</ul>`;
}
function trust(V) {
  const S = V.strength, U = S.U, n = S.n, g = [[n >= 300, '300局以上', `${num(n)}局`], [U.k >= 30, '30人以上', `${U.k}人`], [U.eff >= 15, '特定の人に偏らない', `実質${U.eff.toFixed(1)}人分`], [n > 0 && S.reviewed / n >= 0.6, '6割以上が検討済み', n ? pc(S.reviewed / n, 0) : '–']];
  return sec('データの量', g.every(x => x[0]) ? '細かい違いまで判定できる量があります。' : 'まだ足りない所があります。足りない間は「まだ分からない」が多く出ます。', `<ul class="goals">${g.map(([ok, t, v]) => `<li><span class="${ok ? 'ok' : 'no'}">${ok ? '十分' : '不足'}</span>${t}<b>${v}</b></li>`).join('')}</ul>${V.bad ? small(`ルールどおりに再現できず、除いた対局が${V.bad}局あります。`) : ''}${small('同意して送った人の分だけです。同意しなかった人は打ち方が違うかもしれないので、「利用者全員」の結果とは言い切れません。')}`);
}

// ---------- pages ----------
const count = (V, d) => { const by = new Map(); for (const h of V.hs) { const k = dayOf(h.at), x = by.get(k) ?? [0, new Set()]; x[0]++; x[1].add(h.player); by.set(k, x); } return d.map(x => ({ day: x.day, n: by.get(x.day)?.[0] ?? 0, fresh: 0, p: by.get(x.day)?.[1].size ?? 0 })); };
export const pages = {
  top(V) {
    if (!V.hs) return WAIT; const d = V.daily, now = d.at(-1), tot = d.reduce((t, x) => t + x.n, 0), hs = V.hs;
    return tiles([tile('今日の訪問', num(now.n) + '台', `うち初めて${now.fresh}台`), tile('訪問の合計', num(tot) + '台', `1日平均${(tot / d.length).toFixed(1)}台`), tile('打った人', num(new Set(hs.map(h => h.player)).size) + '人', '同意した人だけ'), tile('集まった対局', num(hs.length) + '局', `検討済み${num(hs.filter(h => h.an).length)}局`)])
      + sec('いま言えること', '', findings(V) + small(`見出しを押すと、くわしいページに移ります。${go('method', '判定のしかた')}`)) + sec('1人ずつ見る', '', peopleLinks(V)) + (V.strength ? trust(V) : '');
  },
  visits(V) {
    if (!V.hs) return WAIT; const d = V.daily, hs = V.hs, g = count(V, d), by = new Map(g.map(x => [x.day, x])), K = back(hs, V.today), L = K.list, a7 = L.find(x => x.d === 7), a30 = L.find(x => x.d === 30), H = habit(hs, Date.now()), rg = x => x ? `95%の範囲 ${pc(x.lo, 0)}〜${pc(x.hi, 0)}` : 'まだ計算できません';
    return sec('日ごとの訪問', weekText(V), legend('初めて', '2回目以降') + fig('fv', '日ごとに訪れた端末の数', e => columns(e, d, q => `${q.day} ${q.n}台(初めて ${q.fresh}、2回目以降 ${q.n - q.fresh})`)), grid(['日', '訪問', '初めて', '2回目以降', '打った人', '対局'], d.slice(-60).reverse().map(x => [x.day, x.n, x.fresh, x.n - x.fresh, by.get(x.day)?.p ?? 0, by.get(x.day)?.n ?? 0])) + small('同じ端末は1日1回だけ数えます。ブラウザのデータを消した人や別の端末は、初めてとして数えます。増減は今日を除く丸1日どうしで比べ、日ごとのばらつきの大きさも計算に入れています。日付は日本時間です。'))
      + sec('日ごとの対局', `${d.length}日間で${num(hs.length)}局、1日平均${(hs.length / d.length).toFixed(1)}局です。`, fig('fh', '日ごとの対局数', e => columns(e, g, q => `${q.day} ${q.n}局(${q.p}人)`)))
      + sec('また打ちに来ているか', '', tiles([tile('7日以内にまた打つ割合', pc(a7?.r, 0), rg(a7)), tile('30日以内にまた打つ割合', pc(a30?.r, 0), rg(a30))]) + (L.length > 2 ? fig('fk', '最初の対局からの日数と、また打った人の割合', e => lines(e, { x: L.map(x => x.d), me: L.map(x => x.r * 100), lo: L.map(x => x.lo * 100), hi: L.map(x => x.hi * 100), unit: '%', say: i => `${L[i].d}日以内: ${pc(L[i].r, 0)}(95%の範囲 ${pc(L[i].lo, 0)}〜${pc(L[i].hi, 0)}、対象${L[i].left}人)` })) : '') + small(`横は最初に打った日からの日数です。まだ日数がたっていない人の分も正しく扱う方法(カプラン・マイヤー法)で計算しています。対象は同意した${K.k}人です。`))
      + sec('打ち方の長さ', '', tiles([tile('1日に打つ局数', H.mid == null ? '–' : H.mid + '局', H.top == null ? '' : `真ん中の人。多い人(上位1割)は${H.top}局以上`), tile('4局・16局を最後まで', pc(H.done.r, 0), H.done.n ? `${H.done.n}回中${H.done.k}回` : 'まだありません')]) + grid(['対局の長さ', '局数', '割合'], ['1局', '4局', '16局'].map((n, i) => [n, num(H.lens[i]), pc(hs.length ? H.lens[i] / hs.length : null, 0)])))
      + (hs.length ? sec('よく打たれる時間', '色が明るいほど対局が多い時間です(日本時間、3時間ごと)。', heat(hs)) : '');
  },
  power(V) {
    const S = V.strength; if (!S) return WAIT; if (!S.n) return NONE;
    const L = S.learn[0], P = S.path, pl = V.places, K = V.links, rows = [{ name: '実際の点数', est: S.raw.diff, lo: S.raw.lo, hi: S.raw.hi }, { name: '牌の運を除いた点数', sub: `検討済み${S.reviewed}局で補正`, est: S.adj.diff, lo: S.adj.lo, hi: S.adj.hi }];
    if (S.head?.kind === 'people') rows.push({ name: '平均的なプレイヤー', sub: '打つ量の多い人に偏らない', est: S.head.mean, lo: S.head.lo, hi: S.head.hi });
    if (V.peer?.x) rows.push({ name: '実力の推定', sub: '少ない局数の分、全体の平均に寄せた値', est: V.peer.x.est, lo: V.peer.x.est - 1.96 * V.peer.x.sd, hi: V.peer.x.est + 1.96 * V.peer.x.sd });
    return few(S.U, V.who) + sec('kdensと比べた強さ', power(V), forest(rows, 1, '点') + small(`1局あたりの点で、0がkdensと互角です。${BAND}「牌の運を除いた点数」は、同じ牌山の同じ席をkdensが打った結果を使い、牌の良し悪しの分を差し引いたものです。`))
      + (P.length > 2 ? sec('推定の移り変わり', '局数が増えると、帯が狭くなって本当の強さに近づきます。', fig('fp', '局数と強さの推定', e => lines(e, { x: P.map(x => x.n), me: P.map(x => x.est), lo: P.map(x => x.lo), hi: P.map(x => x.hi), cut: Math.floor(P.length / 3), unit: '', say: i => `${P[i].n}局の時点: 1局あたり${sg(P[i].est)}点(${sg(P[i].lo)}〜${sg(P[i].hi)})` })) + small('この帯は、途中のどの時点で見ても95%の確かさが保たれる広めの範囲です。帯が0の線から離れたら、そこで結論を出してかまいません。')) : '')
      + (S.head?.se ? sec('あと何局で判定できるか', '', grid(['本当の差(1局あたり)', '必要な局数(合計)', 'いまの達成度'], [1, 2, 3, 5].map(d => { const n = need(S.adj.se ?? S.head.se, S.n, d); return [d + '点', '約' + num(round(n)), pc(Math.min(1, S.n / n), 0)]; })) + small('本当にその大きさの差があるとき、8割の確率で見つけられる局数の目安です。')) : '')
      + sec('点差が生まれた所', top2(S.flow).length ? '' : 'どこで差が付いたかは、まだ分かりません。', forest(S.flow.map(x => ({ name: x.name, est: x.diff, lo: x.lo, hi: x.hi, level: x.level })), 1, '点'), grid(['内訳', V.who || 'プレイヤー', 'kdens', '差', '補正後のp値'], S.flow.map(x => [x.name, sg(x.me), sg(x.ai), sg(x.diff), pv(x.adj)])) + small('1局あたりの点です。全部を足すと、実際の点数のkdensとの差になります。'))
      + sec('1局の点数の散らばり', '', bars(S.spread.map(x => ({ name: x.name, a: x.me / S.n, b: x.ai / S.n / 3, ta: pc(x.me / S.n), tb: pc(x.ai / S.n / 3) })), V.who || 'プレイヤー'))
      + sec('打つほど強くなっているか', L.diff == null ? V.who ? '1人だけでは運と区別できないので、全員のページでだけ判定します。' : '15局以上打った人が8人になると判定できます。' : `局数が2倍になるごとに、1局あたり${sg(L.diff)}点変わっています(95%の範囲 ${sg(L.lo)}〜${sg(L.hi)})。${L.level === 'sure' || L.level === 'hint' ? `<b>${L.diff > 0 ? '上達している' : '下がっている'}ようです。</b>${badge(L.level)}` : '上達しているとも、していないとも、まだ言えません。'}`)
      + (V.who ? '' : sec('強さと結び付いている打ち方', !K ? '分析中…' : K.list ? '' : `20局以上打った人が12人になると分析できます(いま${K.k}人)。`, K?.list ? forest(K.list.map(x => ({ name: x.name, sub: x.k + '人', est: x.r ?? null, level: x.level })), 2) + small('右ほど、その傾向が強い人ほど成績が良いという関係です。一緒に動いているだけで、原因とは限りません。同じ局の偶然で関係が出ないよう、別々の局の成績と比べています。') : ''))
      + sec('席・長さ・時間帯・曜日', top2(S.cuts).length ? '' : '成績がはっきり変わる条件は、見つかっていません。', S.cuts.map(c => `<details class="cut"><summary>${c.name}${badge(c.level)}</summary>${forest(c.rows.map(x => ({ name: x.name, sub: `${x.n}局`, est: x.diff ?? null, lo: x.lo, hi: x.hi, text: x.diff == null ? '–' : undefined })), 1, '点')}${small(`同じ人の中で比べた差です。補正後のp値 ${pv(c.adj)}。${c.p == null ? '10局以上の区分が2つ以上必要です。' : ''}`)}</details>`).join(''))
      + (pl?.n ? sec('4局・16局の順位', `最後まで打った${pl.n}回の平均順位は<b>${pl.rank.mean.toFixed(2)}位</b>です(互角なら2.5位)。`, grid(['順位', '回数', '割合', '95%の範囲'], pl.list.map((w, i) => [`${i + 1}位`, w.k, pc(w.r), `${pc(w.lo, 0)}〜${pc(w.hi, 0)}`]))) : '');
  },
  style(V) {
    const S = V.style; if (!S) return WAIT; if (!V.hs.length) return NONE; const t = top2(S.list), W = V.who || 'プレイヤー', P = (id, label, a) => { const x = Array.from({ length: 20 }, (_, i) => i + 1); return legend(W, 'kdens') + fig(id, label, e => lines(e, { x, me: [...a[0]].slice(1), ai: [...a[1]].slice(1), unit: '%', marks: [1, 5, 10, 15, 20], start: 9, say: i => `${i + 1}巡目まで: ${W} ${a[0][i + 1].toFixed(1)}%、kdens ${a[1][i + 1].toFixed(1)}%` })); };
    return few(S.U, V.who) + sec('kdensとの違い', t.length ? '' : 'kdensとの違いは、まだ見つかっていません。', (t.length ? `<ul>${t.map(x => `<li>${says(x)}</li>`).join('')}</ul>` : '') + sorted(S.list.map(x => styleRow(x, 'kdens')), l => forest(l, 0, '%')) + small(`グラフは、kdensより何%多いか・少ないかです。${BAND}`), styleTable(S.list, W, 'kdens') + small(`同じ卓のkdens 3人と比べています。誤差は${S.U.many ? '人ごと' : '局ごと'}にまとめています。`))
      + (V.who ? sec('ほかのプレイヤーとの違い', '', V.versus ? V.rest.length ? sorted(V.versus.map(x => styleRow(x, 'ほか')), l => forest(l, 0, '%')) : small('ほかの人のデータがまだありません。') : WAIT, V.versus ? styleTable(V.versus.map(x => ({ ...x, need: null })), W, 'ほかの人') : '') : '')
      + sec('聴牌までの速さ', 'その巡目までに聴牌した局の割合です。', P('fr', '聴牌までの速さ', S.ready)) + sec('和了までの速さ', 'その巡目までに和了した局の割合です。', P('fw', '和了までの速さ', S.win));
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
      + sec('判断の違いによる損得', C.total.me == null ? '' : costText(C), forest(C.list.map(x => ({ name: x.name, est: -x.me, lo: -x.hi, hi: -x.lo })), 1, '点') + small(`左ほど損が大きい所です。打牌と鳴きを足すと全体に、序盤・中盤・終盤を足しても全体になります。期待点はこのアプリの推定なので、実際の点数とはずれることがあります。違う判断${num(C.all)}手のうち、推定できた${num(C.est)}手の合計です。`),
        grid(['局面', 'あなたの手', 'kdensの手', '損'], C.big.map(({ h, r }) => [go('hand-' + h.id, `${jp(h.at).slice(5, 10)} ${r.turn + 1}巡目`), act(r.act), act(r.best), r.loss.toFixed(1)])).replace('あなたの手', V.who || 'プレイヤーの手') + small('1手ごとの推定は誤差が大きいので、順番は目安です。'), '損が大きかった判断')
      + sec('よくある癖', H.length ? '' : 'はっきりした癖は、まだ見つかっていません。', H.length ? `<ul class="says">${H.map(x => `<li><b>${x.name}</b>${badge(x.level)}<p>${x.n}回(逆は${x.other}回)</p>${x.tip ? `<p class="soft">${x.tip}</p>` : ''}${casesOf(V, x.cases)}</li>`).join('')}</ul>` : '', grid(['癖', '回数', '逆の回数', 'p値'], [...w.habits].sort((a, b) => a.p - b.p).map(x => [x.name, x.n, x.other, pv(x.p)])) + small('kdensと違う手を選んだ場面で、どちらに偏っているかです。似た癖は一番はっきりしたものにまとめています。'))
      + sec('得意・苦手な局面', `kdensと同じ手を選んだ割合は、全体で<b>${pc(w.same)}</b>です(${num(w.moves)}手)。`, '<h3>打牌</h3>' + sorted(S(0), l => forest(l, 1, 'pt')) + '<h3>鳴きの判断</h3>' + sorted(S(1), l => forest(l, 1, 'pt')) + small(`左ほど苦手、右ほど得意です。難しい場面ほど一致しにくいので、同じ難しさのほかの場面と比べた差(ポイント)で見ています。kdensと違う手がすべて悪い手とは限りません。最近の検討済み${num(w.n)}局(最大${num(DEEP)}局)が対象です。`),
        grid(['局面', '手数', '一致率', '同じ難しさのほかの場面', '差', '補正後のp値'], w.spots.filter(x => x.n).map(x => [x.name, num(x.n), pc(x.same), pc(x.expect), x.diff == null ? '–' : sg(x.diff * 100), pv(x.adj)])))
      + (V.who ? '' : sec('打つほどkdensに近づいているか', L.diff == null ? '15局以上検討した人が8人になると判定できます。' : `局数が2倍になるごとに、一致率は${sg(L.diff * 100, 2)}ポイント変わっています(95%の範囲 ${sg(L.lo * 100, 2)}〜${sg(L.hi * 100, 2)})。${L.level === 'sure' || L.level === 'hint' ? `<b>${L.diff > 0 ? '近づいている' : '離れている'}ようです。</b>${badge(L.level)}` : '変化があるとは、まだ言えません。'}`));
  },
  people(V) {
    const T = V.table, sk = V.strength?.sk; if (!T) return WAIT; if (!T.length) return NONE; const nm = id => V.names.get(id), rt = w => `${pc(w.r)}<small>${pc(w.lo, 0)}〜${pc(w.hi, 0)}</small>`;
    return sec('1人ずつの成績', '名前を押すと、その人専用のページに移ります。', grid(['人', '局数', '1局平均', '実力の推定', '和了率', '放銃率', '和了の番数', '鳴いた局', 'kdensとの一致率', '日数', '最初の日', '最後の日'], T.slice(0, 200).map(p => [go(nm(p.id), nm(p.id)), p.n, sg(p.avg), p.est == null ? '–' : `${sg(p.est)}<small>${sg(p.est - 1.96 * p.sd)}〜${sg(p.est + 1.96 * p.sd)}</small>`, rt(p.win), rt(p.lose), p.fan == null ? '–' : p.fan.toFixed(1), rt(p.open), pc(p.agree), p.days, p.first, p.last])) + small('P1、P2…は、最初に打った順の仮の名前です。だれなのかは分かりません。小さい字は95%の範囲です。') + '<button data-csv="1">対局の一覧をCSVで保存</button>')
      + (sk ? sec('実力の比較', `人による実力の差(標準偏差)は、1局あたり約<b>${sk.tau.toFixed(1)}点</b>と推定されます(95%の範囲 ${sk.lo.toFixed(1)}〜${sk.hi.toFixed(1)}点)。`, forest(sk.list.slice(0, 30).map(p => ({ name: nm(p.id), to: nm(p.id), sub: p.n + '局', est: p.est, lo: p.est - 1.96 * p.sd, hi: p.est + 1.96 * p.sd })), 1, '点') + small('5局以上打った人、上位30人まで。局数が少ない人ほど全体の平均に寄せてあります。帯が重なる人どうしの順位は、まだ決まっていません。'), grid(['人', '局数', 'そのままの平均', '実力の推定', '95%の範囲', 'kdensより強い確率'], sk.list.map(p => [go(nm(p.id), nm(p.id)), p.n, sg(p.raw), sg(p.est), `${sg(p.est - 1.96 * p.sd)}〜${sg(p.est + 1.96 * p.sd)}`, pc(phi(p.est / p.sd), 0)])) + small(`1局ごとの運による散らばりは約${sk.sd.toFixed(0)}点あり、実力の差よりずっと大きいので、少ない局数の成績はほとんど運です。`)) : '')
      + sec('最近の対局', '日時を押すと、その局のくわしいページに移ります。', handRows(V, [...V.hs].reverse().slice(0, 50)));
  },
  my_top(V) {
    const hs = V.hs; if (!hs) return WAIT; if (!hs.length) return NONE; const n = hs.length, S = V.strength, T = V.table?.[0], an = hs.filter(h => h.an), x = V.peer?.x, list = V.peer?.S.sk?.list, place = x && list ? list.indexOf(x) + 1 : null, rt = (w, t) => w ? tile(t, pc(w.r), `95%の範囲 ${pc(w.lo, 0)}〜${pc(w.hi, 0)}`) : tile(t, '…');
    let a = 0, b = 0; const A = [0], B = [0]; for (const h of an) { A.push(a += h.result.scores[h.seat]); B.push(b += h.an.s ?? h.an.shadow?.result.scores[h.seat] ?? 0); }
    return sec(V.who + 'のまとめ', S ? power(V) : '分析中…', tiles([tile('打った局', num(n) + '局', `検討済み${num(an.length)}局`), tile('打った日', new Set(hs.map(h => dayOf(h.at))).size + '日', `${dayOf(hs[0].at).slice(5).replace('-', '/')}〜${dayOf(hs.at(-1).at).slice(5).replace('-', '/')}`), tile('1局平均', sg(hs.reduce((t, h) => t + h.result.scores[h.seat], 0) / n) + '点', '実際の点数'), tile('実力の推定', x ? sg(x.est) + '点' : S?.head ? sg(S.head.mean) + '点' : '–', x ? `${list.length}人中${place}位。kdensより強い確率${pc(phi(x.est / x.sd), 0)}` : S?.head ? `95%の範囲 ${sg(S.head.lo)}〜${sg(S.head.hi)}` : '20局以上で計算'), rt(T?.win, '和了率'), rt(T?.lose, '放銃率'), tile('kdensとの一致率', T ? pc(T.agree) : '…', '検討済みの手'), tile('判断による損得', V.weak ? V.weak.cost?.total.me == null ? '–' : sg(-V.weak.cost.total.me) + '点' : '…', '1局あたり、推定')]))
      + (an.length > 2 ? sec('点数の積み重ね', '同じ牌山・同じ席をkdensが打った場合と比べています。', legend(V.who, 'kdensが打った場合') + fig('fc', '点数の積み重ね', e => lines(e, { x: A.map((_, i) => i), me: A, ai: B, say: i => `${i}局目まで: ${V.who} ${sg(A[i], 0)}点、kdensなら ${sg(B[i], 0)}点` })) + small('検討済みの局だけです。線の上下のほとんどは運なので、強さの判定には上の文を見てください。')) : '')
      + sec('いま言えること', '', findings(V)) + sec('ほかのプレイヤーとの違い', V.versus && !top2(V.versus).length ? 'ほかの人との違いは、まだ見つかっていません。' : '', V.versus ? `<ul>${top2(V.versus).map(x => `<li>${says(x, 'ほかの人')}</li>`).join('')}</ul><p>${go(V.who + '-style', '打ち方のくわしい比較 ›')}</p>` : WAIT)
      + sec('打つ時間', '', heat(hs)) + sec('最近の対局', '', handRows(V, [...hs].reverse().slice(0, 10)) + `<p>${go(V.who + '-hands', `全部の対局(${n}局) ›`)}</p>`);
  },
  my_hands(V) { const hs = V.hs; if (!hs) return WAIT; const l = [...hs].reverse(); return sec(V.who + 'の対局', `新しい順に${num(l.length)}局です。日時を押すと、その局のくわしいページに移ります。`, handRows(V, l.slice(0, 100)) + Array.from({ length: Math.ceil(l.length / 100) - 1 }, (_, i) => `<details><summary>${(i + 1) * 100 + 1}〜${Math.min(l.length, (i + 2) * 100)}局目</summary>${handRows(V, l.slice((i + 1) * 100, (i + 2) * 100))}</details>`).join('') + '<button data-csv="1">この一覧をCSVで保存</button>'); },
  hand(V) {
    const h = V.all.find(x => x.id === V.id); if (!h) return '<p class="soft">この対局は見つかりません。</p>';
    const who = V.names.get(h.player), q = h.an ? spots(V.rules, h) : [], at = new Map(q.filter(x => !x.same).map(x => [x.k, x])), seen = []; let k = 0;
    const g = replay(V.rules, h, t => { const x = at.get(k++); if (x) seen.push({ x, hand: t.hands[h.seat].slice(), drawn: t.phase === 'self' ? t.drawn : null, cur: t.phase === 'self' ? null : t.cur, packs: t.packs[h.seat].map(p => ({ ...p })) }); }), r = h.result, mates = V.all.filter(x => x.match === h.match && x.player === h.player).sort((a, b) => a.no - b.no), i = mates.indexOf(h);
    const meld = p => `<span class="meld">${pais(p.t === 1 ? [p.tile - 1, p.tile, p.tile + 1] : Array(p.t + 1).fill(p.tile))}${p.hidden ? '<small>暗</small>' : ''}</span>`, sort = l => [...l].sort((a, b) => a - b);
    const seat = j => { const s = (h.seat + j) % 4, l = g.hands[s].slice(), win = r.winner === s; if (win && r.type === 'tsumo') l.pop(); return `<div class="seat ${win ? 'won' : ''}"><h3>${WIND[s]}家 ${j ? 'kdens' : who}<b>${sg(r.scores[s], 0)}点</b></h3><div class="pais">${pais(sort(l))}${win ? pai(r.tile, 'hit') : ''}${g.packs[s].map(meld).join('')}</div><div class="pais river">${g.rivers[s].map(d => pai(d.tile, (d.tsumogiri ? 'tg ' : '') + (d.taken == null ? '' : 'gone'))).join('')}</div></div>`; };
    const L = lost(V.rules, h);
    return sec(`${go(who, who)}の対局`, `${jp(h.at)}、${WIND[h.quan]}場${WIND[h.seat]}家、${h.len === 1 ? '1局だけの対局' : `${h.len}局戦の${h.no + 1}局目`}`, `<p class="big">${result(h)} <b>${sg(r.scores[h.seat], 0)}点</b>${h.an?.s != null ? `<small>同じ牌山でkdensが打つと ${sg(h.an.s, 0)}点</small>` : ''}</p><p class="links">${i > 0 ? go('hand-' + mates[i - 1].id, '‹ 前の局') : ''} ${i < mates.length - 1 ? go('hand-' + mates[i + 1].id, '次の局 ›') : ''}</p>`)
      + sec('終わったときの卓', '', [0, 1, 2, 3].map(seat).join('') + small('上の段が手牌と鳴いた牌、下の段が捨て牌です。暗い牌はツモ切り、薄い牌は鳴かれたか、ロンされた牌です。'))
      + (r.fans?.length ? sec('和了の役', '', grid(['役', '番'], [...r.fans.map(([id, n]) => [FAN_JP[id] + (n > 1 ? ' ×' + n : ''), FAN_PT[id] * n]), ['<b>合計</b>', `<b>${r.fan}番</b>`]])) : '')
      + sec('kdensと違った判断', !h.an ? 'まだ検討されていない局です。' : q.length ? `${q.length}手のうち${q.length - seen.length}手が同じでした(一致率${pc((q.length - seen.length) / q.length, 0)})。違った手の期待点は、合計で${Math.abs(L).toFixed(1)}点の${L > 0 ? '損' : '得'}です(推定)。` : '比べられる判断がない局でした。', seen.map(({ x, hand, drawn, cur, packs }) => { const l = hand.slice(); if (drawn != null) l.splice(l.lastIndexOf(drawn), 1); return `<div class="seat"><h3>${x.turn + 1}巡目${x.kind ? `、${TILE_JP[cur]}を鳴くか` : ''}<b>${x.loss == null ? '' : (x.loss > 0 ? '損 ' : '得 ') + Math.abs(x.loss).toFixed(1) + '点'}</b></h3><div class="pais">${pais(sort(l))}${drawn != null ? pai(drawn, 'hit') : ''}${packs.map(meld).join('')}${cur != null ? '<small>捨てられた牌</small>' + pai(cur, 'hit') : ''}</div><p class="vs"><span>${who}: ${act(x.act)}</span><span>kdens: ${act(x.best)}</span><small>kdensが${who}の手を選ぶ確率 ${pc(x.p, 0)}、自分の手を選ぶ確率 ${pc(x.top, 0)}</small></p></div>`; }).join(''));
  },
  method() {
    return sec('判定の4段階', '', grid(['表示', '意味'], [['<span class="lv sure">はっきり</span>', '差があると言えます。たくさんの項目を比べても、何度この画面を見ても、間違える確率は5%以下になるよう作っています'], ['<span class="lv hint">ありそう</span>', 'いま見る限り差がありそうです。データが増えると消えることもあります'], ['<span class="lv same">ほぼ同じ</span>', '差があっても1割より小さいと言えます'], ['まだ分からない', 'データが足りないか、偶然で説明できる範囲です。「差がない」という意味ではありません']]).replace('class="scroll"', 'class="wrap"'))
      + sec('間違えないための工夫', '', `<ul><li><b>人ごとに数える</b>: 10人以上が偏りなく打っているときは、同じ人の対局を1つのまとまりとして誤差を出します。たくさん打つ人に結果が引っぱられるのを防ぎます。</li><li><b>比べる項目の多さ</b>: 20項目を比べれば、差がなくても1つくらいは「珍しい差」が出ます。その分を差し引いています(Holm法)。表のp値は補正後です。</li><li><b>何度も見ること</b>: データが増えるたびに見ていると、偶然の差にいつか当たります。「はっきり」には、いつ見ても確かさが保たれる判定を使っています(${KEEP}局前後で最も敏感)。</li><li><b>運を除く</b>: 同じ牌山・同じ席をkdensが打った結果を使い、牌の良し悪しの分を差し引きます。</li><li><b>少ない局数の人</b>: 成績のほとんどが運なので、全体の平均に寄せて推定します。</li></ul>`)
      + sec('正しさの確認', '本当は差がないデータをコンピューターで作り、判定が間違える割合を確かめました。', grid(['差がないのに、47回見るうちに「差がある」と出た', '割合'], [['ふつうの判定(p値が5%未満)', '38〜46%'], ['このサイトの「はっきり」', '1〜4%']]).replace('class="scroll"', 'class="wrap"') + grid(['95%の範囲に本当の値が入った割合', ''], [['人ごとに数える(このサイト)', '94〜95%'], ['局だけで数える', '約87%']]).replace('class="scroll"', 'class="wrap"'))
      + sec('分からないこと', '', '<ul><li>同意しなかった人のことは分かりません。</li><li>P1、P2…がだれなのかは分かりません。端末を変えた人は別の人として数えます。</li><li>相手はいつもkdensなので、人間どうしの対局での強さとは違うことがあります。</li><li>「損した点」は、このアプリの推定した期待点をもとにしています。</li></ul>');
  },
};
function peopleLinks(V) {
  const l = people(V.hs); return l.length ? `<p class="links chips">${l.slice(0, 24).map(p => go(V.names.get(p.id), `${V.names.get(p.id)}<small>${p.l.length}局</small>`)).join('')}</p><p>${go('people', `全員の成績表(${l.length}人) ›`)}</p>` : NONE;
}
const phi = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), p = Math.exp(-z * z / 2) * 0.3989423 * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - p : p; };
export const sheets = {
  title: V => V.page === 'hand' ? '対局' : V.who ? `${V.who} ${V.MINE[V.page]}` : V.TABS[V.page],
  nav(V) {
    const a = (to, t, on) => `<a href="#${to}" ${on ? 'aria-current="page"' : ''}>${t}</a>`;
    if (V.page === 'hand') { const h = V.all.find(x => x.id === V.id), w = h && V.names.get(h.player); return `<p class="crumb">${go('', '概要')} ›${w ? ` ${go(w, w)} › ${go(w + '-hands', '対局')} ›` : ''} この局</p>`; }
    if (V.who) return `<p class="crumb">${go('', '概要')} › ${go('people', '人')} › ${V.who}</p><div class="tabs">${Object.entries(V.MINE).map(([k, t]) => a(tie(V, k), t, k === V.page)).join('')}</div>`;
    return V.page === 'method' ? `<p class="crumb">${go('', '概要')} › 統計の方法</p>` : `<div class="tabs">${Object.entries(V.TABS).filter(([k]) => k !== 'method').map(([k, t]) => a(k === 'top' ? '' : k, t, k === V.page)).join('')}</div>`;
  },
};
/** After the HTML is in place: charts, which need the real width, and the download. */
let watch = null;
export function wire(V) {
  const l = draws.splice(0), go = () => { for (const [id, f] of l) { const e = document.getElementById(id); if (e?.clientWidth) f(e); } }; go();
  watch?.disconnect(); let w = innerWidth; watch = new ResizeObserver(() => { if (innerWidth !== w) { w = innerWidth; go(); } }); watch.observe(document.body);
  const b = document.querySelector('[data-csv]'); if (b) b.onclick = () => csv(V);
}
function csv(V) {
  const q = x => `"${String(x).replace(/"/g, '""')}"`, rows = [['日時(日本時間)', '人', '対局', '局', '長さ', '場風', '席', '結果', '番数', '点', 'kdensが打った場合の点', '一致率', '判断で損した点', '役'], ...V.hs.map(h => { const r = h.result, a = rate(V.rules, h); return [jp(h.at), V.names.get(h.player), h.match, h.no + 1, h.len, WIND[h.quan], WIND[h.seat], result(h).split(' ')[0], r.fan ?? '', r.scores[h.seat], h.an?.s ?? '', a == null ? '' : a.toFixed(3), h.an ? lost(V.rules, h).toFixed(1) : '', r.fans ? r.fans.map(f => FAN_JP[f[0]]).join('・') : '']; })];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `mcr-${V.who || 'all'}-${V.today}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
