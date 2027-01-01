// The owner's report on everybody who plays on the public site (shown by owner.html, after signing in).
import { Hand, unpackWalls } from './engine.js?v=d7d29f7c';
import { describe, wilson, compute, matches } from './stats.js?v=d7d29f7c';
import { FAN_JP, FAN_PT, WIND } from './tiles.js?v=d7d29f7c';
import { compare, flow, groups, pace } from './deep.js?v=d7d29f7c';
import { situations, spots, habits } from './situ.js?v=d7d29f7c';

const pause = () => new Promise(r => setTimeout(r));
/** Runs f over a list in slices, so that a page stays alive; tell(share done). */
async function each(list, f, tell) { let t = performance.now(); for (let i = 0; i < list.length; i++) { f(list[i]); if (performance.now() - t > 60) { tell?.(i / list.length); await pause(); t = performance.now(); } } }
const played = new WeakMap();   // a row that was checked once is not replayed when the page refreshes
/** Only games that replay by the rules count; devices that share a hand (a restored or copied record) are one player. */
export async function clean(rules, rows, tell) {
  const up = new Map(), root = p => { while (up.get(p) !== p) p = up.get(p); return p; }, first = new Map(), hs = [];
  let bad = 0;
  await each(rows, ({ player, data: r }) => {
    if (!up.has(player)) up.set(player, player);
    try {
      let x = played.get(r);
      if (x === null) throw 0;
      if (!x) {
        played.set(r, null);
        const w = unpackWalls(r.walls), h = new Hand(rules, { quan: r.quan, walls: w });
        if (![0, 1, 2, 3].includes(r.seat) || ![0, 1, 2, 3].includes(r.quan) || !Number.isFinite(r.at) || !/^[\w-]{3,60}$/.test(r.id) || w.flat().sort((a, b) => a - b).some((t, i) => t !== i >> 2)) throw 0;
        for (let i = 0; h.phase !== 'end';) { const c = {}; for (const p of h.deciders()) c[p] = r.moves[i++]; h.step(c); }
        played.set(r, x = { ...r, result: h.result, an: r.an && Array.isArray(r.an.l) ? r.an : undefined });
      }
      const old = first.get(r.id);
      if (old) { up.set(root(player), root(old.player)); if (x.an && !old.an) old.an = x.an; return; }
      x.player = player; first.set(r.id, x); hs.push(x);
    } catch { bad++; }
  }, tell);
  for (const h of hs) h.player = root(h.player);
  return { hs: hs.sort((a, b) => a.at - b.at), bad };
}
const mean = x => x.reduce((a, b) => a + b, 0) / x.length, pc = (x, d = 1) => x == null ? '–' : (x * 100).toFixed(d) + '%', sg = (x, d = 1) => x == null ? '–' : (x > 0 ? '+' : '') + x.toFixed(d);
/** Mean over hands with an error that allows for players differing (sum of residuals per player). */
function clustered(y, who) {
  const m = mean(y), s = new Map(); y.forEach((v, i) => s.set(who[i], (s.get(who[i]) || 0) + v - m));
  const k = s.size, v = [...s.values()].reduce((a, b) => a + b * b, 0);
  return { n: y.length, k, mean: m, se: k > 1 ? Math.sqrt(v * k / (k - 1)) / y.length : null };
}
/** Scores with the luck of the tiles taken out where a review is there: kdens' score on the same walls averages 0. */
export function lucky(hs) {
  const an = hs.filter(h => h.an), y = an.map(h => h.result.scores[h.seat]), s = an.map(h => h.an.s ?? h.an.shadow.result.scores[h.seat]);
  if (an.length < 30) return { b: 0, score: h => h.result.scores[h.seat] };
  const my = mean(y), ms = mean(s), b = s.reduce((t, v, i) => t + (v - ms) * (y[i] - my), 0) / (s.reduce((t, v) => t + (v - ms) ** 2, 0) || 1);
  return { b, score: h => h.result.scores[h.seat] - (h.an ? b * (h.an.s ?? h.an.shadow.result.scores[h.seat]) : 0) };
}
/** How much players really differ, and each player's edge drawn towards the average by how little is known. The spread itself is
 *  uncertain, so the answers are averaged over every spread, weighted by how well it fits (beforehand: half-normal, 3 points a hand as in stats.js). */
export function skill(groups) {
  const g = groups.filter(x => x.y.length >= 5), N = g.reduce((t, x) => t + x.y.length, 0), k = g.length;
  if (k < 2 || N - k < 20) return null;
  const m = g.map(x => mean(x.y)), s2 = g.reduce((t, x, i) => t + x.y.reduce((a, v) => a + (v - m[i]) ** 2, 0), 0) / (N - k), e = g.map(x => s2 / x.y.length), grid = [];
  for (let tau = 0.125; tau < 20; tau += 0.25) {
    const w = e.map(v => 1 / (tau * tau + v)), W = w.reduce((a, b) => a + b), mu = w.reduce((t, v, i) => t + v * m[i], 0) / W;
    grid.push({ tau, W, mu, l: -Math.log(W) / 2 + w.reduce((t, v, i) => t + Math.log(v) / 2 - v * (m[i] - mu) ** 2 / 2, 0) - tau * tau / 18 });
  }
  const top = Math.max(...grid.map(q => q.l)), all = grid.reduce((t, q) => t + (q.p = Math.exp(q.l - top)), 0), avg = f => grid.reduce((t, q) => t + q.p / all * f(q), 0);
  const both = (c, v) => { const a = avg(c); return [a, Math.sqrt(avg(q => v(q) + (c(q) - a) ** 2))]; }, cut = p => { let t = 0; for (const q of grid) if ((t += q.p / all) >= p) return q.tau; return 20; }, [mu, se] = both(q => q.mu, q => 1 / q.W);
  const list = g.map((x, i) => { const f = q => q.tau ** 2 / (q.tau ** 2 + e[i]), [est, sd] = both(q => q.mu + f(q) * (m[i] - q.mu), q => f(q) * e[i] + (1 - f(q)) ** 2 / q.W); return { id: x.id, n: x.y.length, raw: m[i], est, sd }; });
  return { k, mu, se, tau: avg(q => q.tau), lo: cut(0.025), hi: cut(0.975), sd: Math.sqrt(s2), list: list.sort((a, b) => b.est - a.est) };
}
const day = t => new Date(+new Date(t) + 9 * 36e5).toISOString().slice(0, 10);

/** Players by number of hands, with a short name each. */
export function people(hs) {
  const P = new Map(); for (const h of hs) { if (!P.has(h.player)) P.set(h.player, []); P.get(h.player).push(h); }
  return [...P].map(([id, l]) => ({ id, l, days: new Set(l.map(h => day(h.at))) })).sort((a, b) => b.l.length - a.l.length || (a.id < b.id ? -1 : 1)).map((p, i) => ({ ...p, name: 'P' + (i + 1) }));
}
export const DEEP = 2000;
/** hs: cleaned hands. Text in a small Markdown (##, tables, **bold**). names: id -> short name. */
export async function report(rules, hs, { names, bad = 0, one = false, tell } = {}) {
  const out = [], say = (...x) => out.push(...x), players = people(hs), tag = names ?? new Map(players.map(p => [p.id, p.name])), n = hs.length;
  say('## 参加', `対局データを送っている人 ${players.length}人、${n}局(検討済み${hs.filter(h => h.an).length}局${bad ? `、再現できず除いた局${bad}` : ''})。`);
  if (!n) return out.join('\n');
  const c = players.map(p => p.l.length).sort((a, b) => a - b), back = players.filter(p => p.days.size > 1).length;
  say(`1人あたり 中央値${c[c.length >> 1]}局、最多${c.at(-1)}局。別の日にも打った人 ${back}/${players.length}(${pc(wilson(back, players.length).lo, 0)}〜${pc(wilson(back, players.length).hi, 0)})。`);

  const who = hs.map(h => h.player), L = lucky(hs), raw = clustered(hs.map(h => h.result.scores[h.seat]), who), adj = clustered(hs.map(L.score), who), sk = skill(players.map(p => ({ id: p.id, y: p.l.map(L.score) })));
  const line = (t, x) => `| ${t} | ${sg(x.mean)} | ${x.se == null ? '–' : `${sg(x.mean - 1.96 * x.se)} 〜 ${sg(x.mean + 1.96 * x.se)}`} |`;
  say('', '## kdensと比べた強さ(1局あたりの点。0が互角)', '| 見方 | 平均 | 95%の範囲 |', '|---|---|---|', line('実際の点数(局ごとに平均)', raw), line(`牌の運を差し引いた点数`, adj));
  if (sk) say(line(`1人1人を同じ重みに近づけた平均(${sk.k}人、5局以上)`, { mean: sk.mu, se: sk.se }));
  if (players.length < 10) say('', `注意: ${players.length}人しかいないので、範囲は狭めに出ています。「全プレイヤー」の傾向とはまだ言えません。`);
  if (sk) {
    say('', `プレイヤーどうしの実力の散らばり(標準偏差)は1局${sk.tau.toFixed(1)}点と推定され、95%の範囲は${sk.lo.toFixed(1)}〜${sk.hi.toFixed(1)}点です。1局の運による散らばりは${sk.sd.toFixed(0)}点です。`,
      '', '| 人 | 局数 | そのままの平均 | 実力の推定 | 95%の範囲 |', '|---|---|---|---|---|', ...sk.list.slice(0, 30).map(p => `| ${tag.get(p.id)} | ${p.n} | ${sg(p.raw)} | ${sg(p.est)} | ${sg(p.est - 1.96 * p.sd)} 〜 ${sg(p.est + 1.96 * p.sd)} |`), '', '推定は、局数の少ない人ほど全体の平均に寄せています。');
  }
  const m = compare(rules, hs), v = (x, y) => y == null ? '–' : x.kind === 'r' ? pc(y) : y.toFixed(x.d);
  say('', '## 打ち方(全プレイヤー対kdens)', '| 項目 | プレイヤー | kdens | 判定 |', '|---|---|---|---|', ...m.map(x => `| ${x.name} | ${v(x, x.me)} | ${v(x, x.ai)} | ${x.name === '配牌の向聴数' ? '運' : x.sure ? '確か' : x.hint ? '傾向' : '不明'} |`));
  const top = players[0].l.length / n; if (top > 0.3) say('', `注意: 1人が全体の${pc(top, 0)}を打っているので、この表はその人の打ち方に引っ張られています。`);
  const f = flow(hs); say('', '## 点差が生まれた所(1局あたり)', '| 内訳 | プレイヤー | kdens | 差 | 差の95%の範囲 |', '|---|---|---|---|---|', ...f.map(x => `| ${x.name} | ${sg(x.me)} | ${sg(x.ai)} | ${sg(x.me - x.ai)} | ${sg(x.diff.lo)} 〜 ${sg(x.diff.hi)} |`));

  await pause();
  const s = compute(hs.map(h => ({ ...h, an: undefined }))), rr = x => x.n ? `${pc(x.r)}(${pc(x.lo, 0)}〜${pc(x.hi, 0)})` : '–', share = (a, b) => b ? pc(a / b) : '–';
  say('', '## 和了したときの役', `プレイヤーの全${s.wins}和了、kdens 3人の全${s.aiWins}和了のうち、その役が付いた割合です。`);
  if (s.wins + s.aiWins) { const k = s.fans.length; say('| 役 | 番 | プレイヤー | kdens | 判定 |', '|---|---|---|---|---|', ...s.fans.sort((a, b) => (b.me / (s.wins || 1) + b.ai / (s.aiWins || 1)) - (a.me / (s.wins || 1) + a.ai / (s.aiWins || 1))).map(f => `| ${FAN_JP[f.id]} | ${FAN_PT[f.id]} | ${share(f.me, s.wins)}(${f.me}) | ${share(f.ai, s.aiWins)}(${f.ai}) | ${f.p * k < 0.05 ? '確か' : f.p < 0.05 ? '傾向' : '不明'} |`));
    say('', '## 和了の大きさ', '| 番数 | プレイヤー | kdens |', '|---|---|---|', ...s.bands.map(b => `| ${b.b > 99 ? b.a + '番以上' : `${b.a}〜${b.b}番`} | ${share(b.me, s.wins)}(${b.me}) | ${share(b.ai, s.aiWins)}(${b.ai}) |`)); }
  const R1 = pace(rules, hs, 'ready'), W1 = pace(rules, hs, 'win'); say('', '## 速さ', 'その巡目までに聴牌・和了した局の割合です。', '', '| 巡目 | 聴牌 プレイヤー | 聴牌 kdens | 和了 プレイヤー | 和了 kdens |', '|---|---|---|---|---|', ...[3, 6, 9, 12, 15, 20].map(t => `| ${t === 20 ? '最後' : t} | ${R1[0][t].toFixed(1)}% | ${R1[1][t].toFixed(1)}% | ${W1[0][t].toFixed(1)}% | ${W1[1][t].toFixed(1)}% |`));
  for (const [title, names, of] of [['配牌の向聴数ごとの結果', ['2以下', '3', '4', '5以上'], f => Math.max(0, Math.min(3, f.start - 2))], ['鳴いた回数ごとの結果', ['0回', '1回', '2回', '3回以上'], f => Math.min(3, f.open)]])
    say('', `## ${title}`, '| 区分 | 局数 | 和了率 | kdensの和了率 | 放銃率 | kdensの放銃率 | 1局平均 |', '|---|---|---|---|---|---|---|', ...groups(rules, hs, names, of).map(g => `| ${g.name} | ${g.me.n} | ${rr(g.me.win)} | ${rr(g.ai.win)} | ${rr(g.me.lose)} | ${rr(g.ai.lose)} | ${g.me.n ? sg(g.me.score.mean) : '–'} |`));
  // Each player for themselves
  const agree = l => { const q = l.filter(h => h.an).slice(-300).flatMap(h => spots(rules, h)); return q.length ? pc(q.filter(x => x.same).length / q.length) : '–'; }, full = matches(hs).filter(m => m.done && m.len > 1);
  if (!one) { const rows = []; for (const p of players.slice(0, 50)) { const c = compute(p.l.map(h => ({ ...h, an: undefined }))); rows.push(`| ${tag.get(p.id)} | ${p.l.length} | ${sg(c.score.mean)} | ${pc(c.win.me.r)} | ${pc(c.dealin.me.r)} | ${c.winFan.me == null ? '–' : c.winFan.me.toFixed(1)} | ${agree(p.l)} | ${p.days.size} | ${day(p.l.at(-1).at)} |`); await pause(); tell?.(0); }
    say('', '## 1人ずつの成績', players.length > 50 ? '局数の多い50人です。' : '', '| 人 | 局数 | 1局平均 | 和了率 | 放銃率 | 和了の番数 | kdensとの一致率 | 打った日数 | 最後の日 |', '|---|---|---|---|---|---|---|---|---|', ...rows); }
  // When, how long and where they sat
  const cut = (title, label, names, of, l = hs, tail = []) => { const g = names.map(() => []); for (const h of l) { const i = of(h); if (i >= 0) g[i].push(h); } say('', `## ${title}`, `| ${label} | 局数 | 人数 | 和了率 | 1局平均 | 95%の範囲 |`, '|---|---|---|---|---|---|', ...names.map((n, i) => { const x = g[i], c = x.length ? clustered(x.map(h => h.result.scores[h.seat]), x.map(h => h.player)) : null, d = x.length > 1 ? describe(x.map(h => h.result.scores[h.seat])) : null, se = c && Math.max(c.se ?? 0, d ? d.sd / Math.sqrt(x.length) : 0); return `| ${n} | ${x.length} | ${new Set(x.map(h => h.player)).size} | ${x.length ? pc(x.filter(h => h.result.winner === h.seat).length / x.length) : '–'} | ${c ? sg(c.mean) : '–'} | ${se ? `${sg(c.mean - 1.96 * se)} 〜 ${sg(c.mean + 1.96 * se)}` : '–'} |`; }), ...tail); };
  const jst = h => new Date(h.at + 9 * 36e5);
  cut('席ごとの結果', '席', WIND, h => h.seat); cut('対局の長さごとの結果', '長さ', ['1局', '4局', '16局'], h => [1, 4, 16].indexOf(h.len));
  cut('時間帯(日本時間)', '時間', ['0〜5時', '6〜11時', '12〜17時', '18〜23時'], h => jst(h).getUTCHours() / 6 | 0); cut('曜日', '曜日', [...'月火水木金土日'], h => (jst(h).getUTCDay() + 6) % 7);
  const D = [...new Set(hs.map(h => day(h.at)))].sort().slice(-30).reverse(), by = new Map(D.map(d => [d, []])); for (const h of hs) by.get(day(h.at))?.push(h);
  say('', '## 日ごとの対局(最近の30日分)', '| 日 | 打った人 | 局数 | 1局平均 |', '|---|---|---|---|', ...D.map(d => `| ${d} | ${new Set(by.get(d).map(h => h.player)).size} | ${by.get(d).length} | ${sg(mean(by.get(d).map(h => h.result.scores[h.seat])))} |`));
  if (full.length) say('', '## 4局・16局の対局の順位', `最後まで打った${full.length}対局。`, '', '| 順位 | 回数 | 割合 |', '|---|---|---|', ...[1, 2, 3, 4].map(r => { const k = full.filter(m => m.rank === r).length; return `| ${r}位 | ${k} | ${rr(wilson(k, full.length))} |`; }));

  const an = hs.filter(h => h.an).slice(-DEEP);
  await each(an, h => spots(rules, h), tell);
  if (an.length) {
    const many = new Set(an.map(h => h.player)).size >= 15, S = situations(rules, an, many ? h => h.player : undefined), R = an.flatMap(h => spots(rules, h)), same = R.filter(r => r.same).length;
    say('', `## 得意・苦手な局面(最近の検討済み${an.length}局、kdensとの一致率${pc(same / R.length)})`, many ? '誤差は人ごとにまとめて計算しています。' : '人数が15人未満なので、誤差は局ごとにまとめています。打っている人たちについての結果で、プレイヤー一般の傾向とは言えません。', '', '| 局面 | 手数 | 一致率 | 同じ難しさのほかの場面 | 差 | 判定 |', '|---|---|---|---|---|---|',
      ...S.filter(o => o.p != null).sort((a, b) => a.p - b.p).map(o => `| ${o.name} | ${o.n} | ${pc(o.same)} | ${pc(o.expect)} | ${sg(o.diff * 100)} | ${o.sure ? o.diff < 0 ? '**苦手**' : '**得意**' : o.hint ? '傾向' : '不明'} |`));
    const H = habits(rules, an, many ? h => h.player : undefined), name = o => o.fan ? (o.fan === 34 ? '全不靠・組合龍' : o.fan === 49 ? '混一色・清一色' : FAN_JP[o.fan]) + (o.dir > 0 ? 'の見落とし' : 'へのこだわり') : o.text[0];
    say('', '## kdensとのずれの癖', '| 癖 | 回数 | 逆 | 判定 |', '|---|---|---|---|', ...H.list.filter(o => o.p != null).sort((a, b) => a.p - b.p).map(o => `| ${name(o)} | ${o.dir > 0 ? o.more : o.less} | ${o.dir > 0 ? o.less : o.more} | ${o.sure ? '**確か**' : o.hint ? '傾向' : '不明'} |`));
    const half = players.map(p => p.l.filter(h => h.an)).filter(l => l.length >= 10).map(l => { const q = l.map(h => { const r = spots(rules, h); return [r.filter(x => x.same).length - r.reduce((t, x) => t + x.top, 0), r.length]; }), k = q.length >> 1, e = x => x.reduce((t, y) => t + y[0], 0) / Math.max(1, x.reduce((t, y) => t + y[1], 0)); return e(q.slice(k)) - e(q.slice(0, k)); });
    if (half.length >= 5) { const d = describe(half); say('', `## 打つほどkdensに近づいているか`, `10局以上検討した${half.length}人の、前半から後半への一致率の変化は平均${sg(d.mean * 100)}ポイント(95%の範囲 ${sg(d.lo * 100)} 〜 ${sg(d.hi * 100)}、p=${d.p.toFixed(3)})。難しさはそろえてあります。`); }
  }
  return out.join('\n');
}
