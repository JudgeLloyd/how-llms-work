// Web Worker: loads GPT-2 once and runs it off the main thread.
// Each "session" keeps its own KV cache + token list. When asked to evaluate a token list,
// the worker reuses the longest common prefix it already processed (that's the KV cache
// doing its job) and only runs the new tokens.
import { GPT2, topKProbs } from './gpt2.js';

let model = null;
let loading = null;
const sessions = new Map();

async function load() {
  if (model) return;
  if (loading) return loading;
  loading = (async () => {
    const manifest = await (await fetch('../../models/gpt2/manifest.json')).json();
    // The online copy splits the weights into parts (GitHub refuses files over 100 MB);
    // the local copy uses one file. Either way the bytes are joined into one buffer.
    const parts = manifest.parts || ['weights.bin'];
    const total = manifest.bytes;
    const buf = new Uint8Array(total);
    let got = 0;
    for (const part of parts) {
      const res = await fetch(`../../models/gpt2/${part}`);
      if (!res.ok) throw new Error('Model weights not found (app/models/gpt2/weights.bin). Run tools/export_weights.py.');
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf.set(value, got);
        got += value.length;
        postMessage({ type: 'progress', loaded: got, total });
      }
    }
    model = new GPT2(manifest, buf.buffer);
  })();
  return loading;
}

function evaluate({ session = 'default', tokens, noCache = false, attn = false, lens = 0, topk = 0 }) {
  const t0 = performance.now();
  let s = sessions.get(session);
  if (!s || noCache) { s = { cache: model.newCache(), tokens: [] }; sessions.set(session, s); }
  // reuse the shared prefix
  let common = 0;
  while (common < s.tokens.length && common < tokens.length && s.tokens[common] === tokens[common]) common++;
  if (common === tokens.length && common > 0) common--;      // must re-run the last token to get its logits
  s.cache.len = common;
  s.tokens = tokens.slice(0, common);

  let out = null;
  const attnPerToken = [];
  const lensPerToken = [];
  for (let i = common; i < tokens.length; i++) {
    const last = i === tokens.length - 1;
    out = model.step(tokens[i], s.cache, { logits: last, attn, lens: lens || 0 });
    s.tokens.push(tokens[i]);
    if (attn) attnPerToken.push(out.attn);
    if (lens) lensPerToken.push(out.lens);
  }
  const ms = performance.now() - t0;
  const logits = Float32Array.from(out.logits);
  return {
    logits,
    final: out.final,
    top: topk ? topKProbs(logits, topk) : null,
    attn: attn ? attnPerToken : null,      // for each newly processed token: [layer][head][Float32Array]
    lens: lens ? lensPerToken : null,
    stats: { ms, processed: tokens.length - common, reused: common, total: tokens.length },
  };
}

onmessage = async (e) => {
  const { id, type } = e.data;
  try {
    if (type === 'load') { await load(); postMessage({ id, ok: true, result: { config: model.cfg } }); return; }
    await load();
    if (type === 'eval') {
      const result = evaluate(e.data);
      postMessage({ id, ok: true, result }, [result.logits.buffer]);
    } else if (type === 'reset') {
      sessions.delete(e.data.session);
      postMessage({ id, ok: true, result: null });
    }
  } catch (err) {
    postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};
