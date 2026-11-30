// A complete GPT-2 forward pass in plain JavaScript.
// ---------------------------------------------------------------------------
// This file IS the model: everything the earlier sections described happens here,
// in order. It runs in a Web Worker (see worker.js) so the page stays responsive.
//
//   token id ─► embedding + position ─► 12 × [ LayerNorm ► attention ► add ► LayerNorm ► MLP ► add ]
//            ─► final LayerNorm ─► compare with every token embedding ─► 50,257 logits
//
// Weights come from tools/export_weights.py: big matrices are int8 with one scale per
// row (4× smaller than float32), stored as [out, in] so each output is one dot product.

export class GPT2 {
  constructor(manifest, buffer) {
    this.cfg = manifest.config;
    const { dModel, nHead } = this.cfg;
    this.dHead = dModel / nHead;
    this.t = {};
    for (const [name, m] of Object.entries(manifest.tensors)) {
      const n = m.shape.reduce((a, b) => a * b, 1);
      if (m.dtype === 'f32') this.t[name] = new Float32Array(buffer, m.offset, n);
      else {
        const g = m.group || m.shape[1];
        this.t[name] = { q: new Int8Array(buffer, m.offset, n), s: new Float32Array(buffer, m.scaleOffset, m.shape[0] * (m.shape[1] / g)), rows: m.shape[0], cols: m.shape[1], g };
      }
    }
    // scratch buffers (reused for every token)
    const d = dModel;
    this.x = new Float32Array(d);
    this.xn = new Float32Array(d);
    this.qkv = new Float32Array(3 * d);
    this.att = new Float32Array(d);
    this.tmp = new Float32Array(d);
    this.hid = new Float32Array(4 * d);
    this.logits = new Float32Array(this.cfg.vocab);
  }

  /** A fresh KV cache: the keys and values of every token seen so far, for every layer. */
  newCache() {
    const { nLayer, nCtx, dModel } = this.cfg;
    return {
      len: 0,
      k: Array.from({ length: nLayer }, () => new Float32Array(nCtx * dModel)),
      v: Array.from({ length: nLayer }, () => new Float32Array(nCtx * dModel)),
    };
  }

  /**
   * Feed ONE token through the whole network at position cache.len.
   * opts.attn   → also return this token's attention weights [layer][head][0..pos]
   * opts.logits → compute the 50,257 output scores (skip while pre-filling a prompt)
   * opts.lens   → also decode the residual stream after every layer (logit lens, top-k ids)
   */
  step(tokenId, cache, opts = {}) {
    const { nLayer, nHead, dModel: d, nCtx, lnEps } = this.cfg;
    const pos = cache.len;
    if (pos >= nCtx) throw new Error(`Context window full (${nCtx} tokens)`);
    const { x, xn, qkv, att, tmp, hid } = this;
    const T = this.t;
    const attnOut = opts.attn ? [] : null;
    const lens = opts.lens ? [] : null;

    // 1. Embedding lookup + learned position vector
    const E = T.wte, P = T.wpe;
    const eo = tokenId * d, po = pos * d;
    const esO = tokenId * (d / E.g), psO = pos * (d / P.g);
    for (let i = 0; i < d; i++) x[i] = E.q[eo + i] * E.s[esO + ((i / E.g) | 0)] + P.q[po + i] * P.s[psO + ((i / P.g) | 0)];
    if (lens) lens.push(this.topIds(x, opts.lens));

    const dh = this.dHead, scale = 1 / Math.sqrt(dh);
    for (let L = 0; L < nLayer; L++) {
      // 2. LayerNorm → Q, K, V (one matrix produces all three)
      layerNorm(x, T[`h${L}.ln1.g`], T[`h${L}.ln1.b`], lnEps, xn);
      matVecQ8(T[`h${L}.attn.w`], xn, T[`h${L}.attn.b`], qkv);
      const K = cache.k[L], V = cache.v[L];
      K.set(qkv.subarray(d, 2 * d), pos * d);       // remember this token's key…
      V.set(qkv.subarray(2 * d, 3 * d), pos * d);   // …and value (the KV cache)

      // 3. Attention, head by head: compare my query with every earlier key (causal: 0..pos only)
      const layerAttn = attnOut ? [] : null;
      for (let h = 0; h < nHead; h++) {
        const qo = h * dh;
        const w = new Float32Array(pos + 1);
        let max = -Infinity;
        for (let t = 0; t <= pos; t++) {
          let s = 0;
          const ko = t * d + qo;
          for (let j = 0; j < dh; j++) s += qkv[qo + j] * K[ko + j];
          s *= scale;
          w[t] = s;
          if (s > max) max = s;
        }
        let sum = 0;
        for (let t = 0; t <= pos; t++) { w[t] = Math.exp(w[t] - max); sum += w[t]; }   // softmax
        for (let j = 0; j < dh; j++) att[qo + j] = 0;
        for (let t = 0; t <= pos; t++) {
          const wt = (w[t] /= sum);
          const vo = t * d + qo;
          for (let j = 0; j < dh; j++) att[qo + j] += wt * V[vo + j];                  // blend the values
        }
        if (layerAttn) layerAttn.push(w);
      }
      if (attnOut) attnOut.push(layerAttn);

      // 4. Mix the heads with W_O and ADD to the residual stream
      matVecQ8(T[`h${L}.proj.w`], att, T[`h${L}.proj.b`], tmp);
      for (let i = 0; i < d; i++) x[i] += tmp[i];

      // 5. MLP: LayerNorm → expand to 3,072 → GELU → compress to 768 → ADD
      layerNorm(x, T[`h${L}.ln2.g`], T[`h${L}.ln2.b`], lnEps, xn);
      matVecQ8(T[`h${L}.fc.w`], xn, T[`h${L}.fc.b`], hid);
      for (let i = 0; i < hid.length; i++) hid[i] = gelu(hid[i]);
      matVecQ8(T[`h${L}.mproj.w`], hid, T[`h${L}.mproj.b`], tmp);
      for (let i = 0; i < d; i++) x[i] += tmp[i];

      if (lens) lens.push(this.topIds(x, opts.lens));
    }
    cache.len = pos + 1;

    // 6. Final LayerNorm, then score every vocabulary token: logit = final vector · token embedding
    let logits = null, final = null;
    if (opts.logits !== false) {
      layerNorm(x, T['lnf.g'], T['lnf.b'], lnEps, xn);
      matVecQ8(E, xn, null, this.logits);
      logits = this.logits;
      final = Float32Array.from(xn);
    }
    return { logits, attn: attnOut, lens, final };
  }

  /** Logit-lens helper: final LayerNorm + unembedding on a mid-network vector; return the top-k ids & probs. */
  topIds(x, k) {
    const { lnEps } = this.cfg;
    const xn = new Float32Array(x.length);
    layerNorm(x, this.t['lnf.g'], this.t['lnf.b'], lnEps, xn);
    const lg = new Float32Array(this.cfg.vocab);
    matVecQ8(this.t.wte, xn, null, lg);
    return topKProbs(lg, k);
  }
}

/* ------------------------------------------------------------------ building blocks */

/** out[r] = Σ_groups scale[r,g] · (Σ_c∈g W[r,c]·x[c]) + bias[r]   (int8 weights, float32 activations) */
export function matVecQ8(W, x, bias, out) {
  const { q, s, rows, cols, g } = W;
  const ng = cols / g;
  for (let r = 0; r < rows; r++) {
    let total = 0;
    const base = r * cols, sBase = r * ng;
    for (let k = 0; k < ng; k++) {
      let a0 = 0, a1 = 0, a2 = 0, a3 = 0;
      const start = base + k * g, xs = k * g;
      for (let c = 0; c < g; c += 4) {
        a0 += q[start + c] * x[xs + c];
        a1 += q[start + c + 1] * x[xs + c + 1];
        a2 += q[start + c + 2] * x[xs + c + 2];
        a3 += q[start + c + 3] * x[xs + c + 3];
      }
      total += (a0 + a1 + a2 + a3) * s[sBase + k];
    }
    out[r] = total + (bias ? bias[r] : 0);
  }
  return out;
}

export function layerNorm(x, g, b, eps, out) {
  const n = x.length;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += x[i];
  mean /= n;
  let v = 0;
  for (let i = 0; i < n; i++) { const dd = x[i] - mean; v += dd * dd; }
  const inv = 1 / Math.sqrt(v / n + eps);
  for (let i = 0; i < n; i++) out[i] = (x[i] - mean) * inv * g[i] + b[i];
  return out;
}

/** GELU, tanh approximation (the exact variant GPT-2 was trained with) */
export function gelu(x) {
  return 0.5 * x * (1 + Math.tanh(0.7978845608028654 * (x + 0.044715 * x * x * x)));
}

/** Softmax over all logits, return the k most likely [id, prob] pairs. */
export function topKProbs(logits, k) {
  let max = -Infinity;
  for (let i = 0; i < logits.length; i++) if (logits[i] > max) max = logits[i];
  let sum = 0;
  for (let i = 0; i < logits.length; i++) sum += Math.exp(logits[i] - max);
  const best = [];
  for (let i = 0; i < logits.length; i++) {
    const v = logits[i];
    if (best.length < k || v > best[best.length - 1][1]) {
      best.push([i, v]);
      best.sort((a, b) => b[1] - a[1]);
      if (best.length > k) best.pop();
    }
  }
  return best.map(([i, v]) => [i, Math.exp(v - max) / sum]);
}
