// The worker behind reviews: everything that is not kdens itself is worked out here, so that the page stays free.
import { Rules } from './engine.js?v=ff008eb6';
import { Models } from './models.js?v=ff008eb6';
import { analyze } from './analysis.js?v=ff008eb6';
import { wins8 } from './outlook.js?v=ff008eb6';
import { features } from './calls.js?v=ff008eb6';

let rules, models, at, seq = 0, urgent = 0, hold = false, rest = 0, timer = 0, waiting = [];
const asked = new Map();
const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); };
const ask = m => new Promise((ok, no) => { asked.set(++seq, { ok, no }); postMessage({ ...m, ask: seq }); });
/** Nothing runs while a live hand needs the processor, and a review nobody waits for lets the others, and somebody using the page, go first. */
const gate = async job => { while (hold || (job.quiet && (urgent || performance.now() < rest))) await new Promise(ok => waiting.push(ok)); };
const open = () => { const l = waiting; waiting = []; l.forEach(f => f()); };

const jobs = new Map();
/** Without the estimates' file a review goes on; they are added the next time the hand is opened. */
let coming = null;
const learn = () => coming ??= get(at.estimates).then(b => { models = new Models(b); }).catch(() => { coming = null; });
/** For each hand the waits that win with 8 fan: [tile, unseen copies, copies expected in the walls or null]. */
async function look({ h, me, hands, wall, held }) {
  const all = hands.map(x => wins8(rules, h, me, x)); if (!all.some(l => l.length)) return all;
  await learn();
  return all.map(l => { const q = models?.inWalls(features(h, me, l.map(x => x[0])), wall, held); return l.map(([t, n], i) => [t, n, q ? n * q[i] : null]); });
}
async function review({ id, rec, quiet }) {
  const job = { quiet }; jobs.set(id, job); if (!quiet) urgent++;
  try {
    await learn();
    const ai = {
      free: () => gate(job),
      probs: async (obs, legal) => { if (legal.length === 1) return [1]; await gate(job); return ask({ probs: [obs, legal] }); },
      async choose(obs, legal) { const p = await this.probs(obs, legal); return legal[p.indexOf(Math.max(...p))]; },
    };
    let shown = 0;
    const an = await analyze({ rules, ai, models }, rec, p => { if (p - shown > 0.01) postMessage({ id, p: shown = p }); }, (...part) => postMessage({ id, part }));
    postMessage({ id, an });
  } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
  jobs.delete(id); if (!job.quiet) { urgent--; open(); }
}
const first = new Promise(ok => { self.started = ok; });
onmessage = async ({ data }) => {
  if (data.init) { at = data.init; rules = await Rules.load(await get(at.rules)); return self.started(); }
  if (data.answer) { const q = asked.get(data.answer); asked.delete(data.answer); return data.error ? q.no(new Error(data.error)) : q.ok(data.p); }
  if ('hold' in data) { hold = data.hold; if (!hold) open(); return; }
  if (data.rest) { rest = performance.now() + data.rest; clearTimeout(timer); timer = setTimeout(open, data.rest + 5); return; }
  if (data.hurry) { const j = jobs.get(data.hurry); if (j?.quiet) { j.quiet = false; urgent++; open(); } return; }
  await first;
  if (data.look) return look(data.look).then(looked => postMessage({ id: data.id, looked }), e => postMessage({ id: data.id, error: String(e) }));
  review(data);
};
