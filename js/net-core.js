// Loads one kdens student into a WASM instance and runs it. Used by the worker and by the Node tests.
const C = 128, BLOCKS = 40;
export function tensors(planes = 38, outputs = 235) {
  const l = [[0, 0, C * planes * 9], [1, 0, C]];
  for (let i = 1; i <= BLOCKS * 2; i++) l.push([0, i, C * C * 9], [1, i, C]);
  l.push([2, 0, C * 36 * 512], [3, 0, 512], [4, 0, 512 * outputs], [5, 0, outputs]);
  return l;
}
export const weightBytes = (planes, outputs) => tensors(planes, outputs).reduce((s, t) => s + t[2] * 2, 0);

export class Net {
  static async create(wasm, weights, planes = 38, outputs = 235) {
    if (weights.byteLength !== weightBytes(planes, outputs)) throw new Error(`weight file has ${weights.byteLength} bytes`);
    const { instance } = await WebAssembly.instantiate(wasm, {});
    const x = instance.exports, n = new Net();
    x._initialize();
    const staging = x.net_init(planes, outputs);
    if (!staging) throw new Error('not enough memory for the network');
    let off = 0;
    for (const [kind, i, len] of tensors(planes, outputs)) {
      new Uint8Array(x.memory.buffer, staging, len * 2).set(new Uint8Array(weights, off, len * 2));
      x.net_load(kind, i);
      off += len * 2;
    }
    n.x = x; n.obs = x.obs_ptr(); n.out = x.out_ptr(); n.hid = x.hid_ptr(); n.planes = planes; n.outputs = outputs;
    return n;
  }
  /** The 512 values of the last hidden layer after a run. */
  hidden() { return new Float32Array(this.x.memory.buffer, this.hid, 512).slice(); }
  /** obs: planes*36 values. Returns the raw outputs (kdens: 235 logits). */
  logits(obs) {
    new Float32Array(this.x.memory.buffer, this.obs, this.planes * 36).set(obs);
    this.x.net_run();
    return new Float32Array(this.x.memory.buffer, this.out, this.outputs).slice();
  }
}
/** Softmax over the legal actions, in the order given. */
export function softmax(o, legal) {
  const max = Math.max(...legal.map(a => o[a])), e = legal.map(a => Math.exp(o[a] - max)), s = e.reduce((p, v) => p + v, 0);
  return e.map(v => v / s);
}
