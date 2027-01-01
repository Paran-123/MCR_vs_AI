// Loads one kdens student into a WASM instance and runs it. Used by the worker and by the Node tests.
const C = 128, BLOCKS = 40, PLANES = 38, OUTPUTS = 235;
function tensors() {
  const l = [[0, 0, C * PLANES * 9], [1, 0, C]];
  for (let i = 1; i <= BLOCKS * 2; i++) l.push([0, i, C * C * 9], [1, i, C]);
  l.push([2, 0, C * 36 * 512], [3, 0, 512], [4, 0, 512 * OUTPUTS], [5, 0, OUTPUTS]);
  return l;
}
export const WEIGHT_BYTES = tensors().reduce((s, t) => s + t[2] * 2, 0);

export class Net {
  static async create(wasm, weights) {
    if (weights.byteLength !== WEIGHT_BYTES) throw new Error(`weight file has ${weights.byteLength} bytes`);
    const { instance } = await WebAssembly.instantiate(wasm, {});
    const x = instance.exports, n = new Net();
    x._initialize();
    const staging = x.net_init();
    if (!staging) throw new Error('not enough memory for the network');
    let off = 0;
    for (const [kind, i, len] of tensors()) {
      new Uint8Array(x.memory.buffer, staging, len * 2).set(new Uint8Array(weights, off, len * 2));
      x.net_load(kind, i);
      off += len * 2;
    }
    n.x = x; n.obs = x.obs_ptr(); n.out = x.out_ptr();
    return n;
  }
  /** obs: 38 planes of 36 values. Returns the 235 logits. */
  logits(obs) {
    new Float32Array(this.x.memory.buffer, this.obs, PLANES * 36).set(obs);
    this.x.net_run();
    return new Float32Array(this.x.memory.buffer, this.out, OUTPUTS).slice();
  }
}
/** Softmax over the legal actions, in the order given. */
export function softmax(o, legal) {
  const max = Math.max(...legal.map(a => o[a])), e = legal.map(a => Math.exp(o[a] - max)), s = e.reduce((p, v) => p + v, 0);
  return e.map(v => v / s);
}
