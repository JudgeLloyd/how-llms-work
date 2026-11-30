// Main-thread wrapper around the GPT-2 worker + sampling helpers used by Stage 3.
import { h } from '../ui.js';

let worker = null;
let seq = 0;
const pending = new Map();
const progressListeners = new Set();
let loadPromise = null;
let loaded = false;

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const m = e.data;
    if (m.type === 'progress') { progressListeners.forEach((fn) => fn(m.loaded, m.total)); return; }
    const p = pending.get(m.id);
    if (!p) return;
    pending.delete(m.id);
    m.ok ? p.resolve(m.result) : p.reject(new Error(m.error));
  };
  worker.onerror = (e) => { for (const p of pending.values()) p.reject(new Error(e.message || 'Worker error')); pending.clear(); };
  return worker;
}

function call(msg) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ ...msg, id });
  });
}

export const isLoaded = () => loaded;

export function loadModel(onProgress) {
  if (onProgress) progressListeners.add(onProgress);
  if (!loadPromise) loadPromise = call({ type: 'load' }).then((r) => { loaded = true; return r; }).catch((e) => { loadPromise = null; throw e; });
  return loadPromise.finally(() => onProgress && progressListeners.delete(onProgress));
}

/** Run the model on a token list. Returns { logits, final, top, attn, lens, stats }. */
export function evaluate(tokens, opts = {}) { return call({ type: 'eval', tokens, ...opts }); }
export function resetSession(session) { return call({ type: 'reset', session }); }

/** A loading card that shows download progress, then calls ready(). */
export function modelGate(ready) {
  const bar = h('i', { style: { width: '0%' } });
  const label = h('span', 'Loading GPT-2 (140 MB)…');
  const box = h('div.model-gate', h('div.row', h('div.spinner'), label), h('div.gate-bar', bar),
    h('p.small.muted', 'The real GPT-2 model runs right here in your browser, using a JavaScript engine written for this project. Loading takes a few seconds the first time.'));
  loadModel((got, total) => {
    bar.style.width = `${(got / total) * 100}%`;
    label.textContent = `Loading GPT-2… ${(got / 1e6).toFixed(0)} / ${(total / 1e6).toFixed(0)} MB`;
  }).then(() => ready()).catch((e) => {
    box.replaceChildren(h('div.card.error-card', h('h3', 'Could not load the model'), h('p', String(e.message)),
      h('p.small', 'The rest of the site still works. The live model needs app/models/gpt2/ (created by tools/export_weights.py).')));
  });
  return box;
}

/* ------------------------------------------------------------------ probability helpers */

/** Softmax with temperature over the full logits. T→0 is handled as greedy (one-hot). */
export function softmaxT(logits, T = 1) {
  const n = logits.length;
  const out = new Float32Array(n);
  if (T <= 0.001) {
    let best = 0;
    for (let i = 1; i < n; i++) if (logits[i] > logits[best]) best = i;
    out[best] = 1;
    return out;
  }
  let max = -Infinity;
  for (let i = 0; i < n; i++) if (logits[i] > max) max = logits[i];
  let sum = 0;
  for (let i = 0; i < n; i++) { out[i] = Math.exp((logits[i] - max) / T); sum += out[i]; }
  for (let i = 0; i < n; i++) out[i] /= sum;
  return out;
}

/** Indices sorted by probability (descending), first `limit` only. */
export function topIndices(probs, limit = 50) {
  const idx = [];
  for (let i = 0; i < probs.length; i++) {
    if (idx.length < limit || probs[i] > probs[idx[idx.length - 1]]) {
      // insertion into small sorted list
      let j = idx.length;
      idx.push(i);
      while (j > 0 && probs[idx[j - 1]] < probs[i]) { idx[j] = idx[j - 1]; j--; }
      idx[j] = i;
      if (idx.length > limit) idx.pop();
    }
  }
  return idx;
}

/**
 * Apply temperature, then top-k, then top-p (nucleus) filtering.
 * Returns { probs (renormalised Float32Array), kept: sorted ids that survive, cut: reason per id }.
 */
export function filteredDistribution(logits, { temperature = 1, topK = 0, topP = 1 } = {}) {
  const p = softmaxT(logits, temperature);
  const order = topIndices(p, Math.max(topK || 0, 400));
  let kept = order;
  if (topK > 0) kept = kept.slice(0, topK);
  if (topP < 1) {
    let cum = 0;
    const k2 = [];
    for (const i of kept) { k2.push(i); cum += p[i]; if (cum >= topP) break; }
    kept = k2;
  }
  const keepSet = new Set(kept);
  const renorm = kept.reduce((s, i) => s + p[i], 0);
  const out = new Float32Array(p.length);
  if (topK > 0 || topP < 1) for (const i of kept) out[i] = p[i] / renorm;
  else out.set(p);
  return { probs: out, raw: p, kept, keepSet, order };
}

/** Draw one token id from a probability vector. */
export function sample(probs, rng = Math.random) {
  let r = rng();
  for (let i = 0; i < probs.length; i++) { r -= probs[i]; if (r <= 0) return i; }
  let best = 0;
  for (let i = 1; i < probs.length; i++) if (probs[i] > probs[best]) best = i;
  return best;
}
