// One network per worker: a kdens student, or the deal-in model. Weights are fetched once (with progress) and kept in IndexedDB.
import { Net, weightBytes } from './net-core.js?v=87b2cca5';
let net, first, WEIGHT_BYTES;

const idb = () => new Promise((ok, no) => {
  const r = indexedDB.open('kdens-weights', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('w');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

async function weights(url, key) {
  let db = null;
  try {
    db = await idb();
    const hit = await req(db.transaction('w').objectStore('w').get(key));
    if (hit?.byteLength === WEIGHT_BYTES) return hit;
  } catch { /* storage blocked: just download */ }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const buf = new Uint8Array(WEIGHT_BYTES), rd = res.body.getReader();
  let n = 0, sent = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    if (n + value.length > WEIGHT_BYTES) throw new Error('モデルファイルのサイズが不正です');
    buf.set(value, n); n += value.length;
    if (n - sent > 3e5) { postMessage({ progress: n / WEIGHT_BYTES }); sent = n; }
  }
  if (n !== WEIGHT_BYTES) throw new Error('モデルのダウンロードが途中で切れました');
  try { await req(db.transaction('w', 'readwrite').objectStore('w').put(buf.buffer, key)); } catch { /* not cached */ }
  return buf.buffer;
}

onmessage = async ({ data }) => {
  try {
    if (data.init) {
      const { planes = 38, outputs = 235 } = data;
      first = data.hidden; WEIGHT_BYTES = weightBytes(planes, outputs);
      const get = u => fetch(u).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); });
      const code = get(data.fma).catch(() => null).then(b => b && WebAssembly.validate(b) ? b : get(data.wasm));
      const [wasm, w] = await Promise.all([code, weights(data.url, data.key)]);
      postMessage({ progress: 1 });
      net = await Net.create(wasm, w, planes, outputs);
      postMessage({ ready: true });
    } else { const p = net.logits(data.obs), hid = first ? net.hidden() : undefined; postMessage({ id: data.id, p, hid }, hid ? [p.buffer, hid.buffer] : [p.buffer]); }
  } catch (e) { postMessage({ error: String(e?.message || e) }); }
};
