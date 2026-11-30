import { h, html, section, explain, card, badge, keyIdea, deeper, barList, fmt, sleep } from '../ui.js';
import { tokenize, getTokenizer } from '../state.js';
import { modelGate, evaluate, resetSession } from '../model/client.js';
import { LANGS } from './tokenTax.js';
import { quiz } from '../quiz.js';

const WINDOWS = [
  ['GPT-2 (2019)', 1024],
  ['GPT-3 (2020)', 2048],
  ['GPT-4 (2023)', 8192],
  ['Llama 3.1 (2024)', 128000],
  ['Claude 3 (2024)', 200000],
  ['Gemini 1.5 Pro (2024)', 1000000],
];

export async function render(root, meta) {
  const tok = await getTokenizer('gpt2');
  let alive = true;

  // ---------- 1. how much text fits, per language (token tax tie-in)
  let tokKey = 'gpt2';
  const fitBox = h('div');
  const counts = {};
  for (const [nm, , text] of LANGS) {
    counts[nm] = {};
    for (const k of ['gpt2', 'o200k']) counts[nm][k] = (await tokenize(text, k)).ids.length;
  }
  function paintFit() {
    const win = tokKey === 'gpt2' ? 1024 : 128000;
    fitBox.replaceChildren(
      barList(LANGS.map(([nm]) => ({ label: nm, value: win / counts[nm][tokKey], note: `${Math.floor(win / counts[nm][tokKey]).toLocaleString()} sentences` })), { labelWidth: 100, mono: false, color: 'var(--stage-3)' }),
      h('p.small.muted', { style: { marginTop: '8px' } }, html(`How many copies of "The cat is sleeping on the warm mat." fit in a <b>${win.toLocaleString()}-token</b> window (${tokKey === 'gpt2' ? 'GPT-2\'s window and tokenizer' : 'a modern 128K window with the GPT-4o tokenizer'}). Same meaning, very different capacity.`)),
    );
  }
  const seg = h('div.seg',
    h('button.active', { type: 'button', onclick: (e) => { tokKey = 'gpt2'; setSeg(e); paintFit(); } }, 'GPT-2 · 1,024 tokens'),
    h('button', { type: 'button', onclick: (e) => { tokKey = 'o200k'; setSeg(e); paintFit(); } }, 'GPT-4o tokenizer · 128K'));
  const setSeg = (e) => { seg.querySelectorAll('button').forEach((b) => b.classList.remove('active')); e.target.classList.add('active'); };

  // ---------- 2. window sizes over time (log scale)
  const winBox = barList(WINDOWS.map(([n, w]) => ({ label: n, value: Math.log10(w), note: w >= 1e6 ? `${w / 1e6}M` : w >= 1000 ? `${Math.round(w / 1000)}K` : `${w}` })), { max: 6.2, labelWidth: 160, mono: false, color: 'var(--stage-3)' });

  // ---------- 3. KV cache race (live)
  const N_NEW = 12;
  const raceBox = h('div');
  const raceBtn = h('button.btn.primary', { onclick: race }, '🏁 Start the race');
  async function race() {
    raceBtn.disabled = true;
    const prompt = tok.encode('The history of the city begins in the');
    const lanes = ['With KV cache', 'Without cache (recompute everything)'].map((label) => {
      const fill = h('i');
      const info = h('span.mono.small', '0 ms');
      const box = h('div.race-lane', h('span.small', { style: { fontWeight: 700 } }, label), h('div.race-track', fill), info);
      return { fill, info, box, ms: 0, done: 0, work: 0 };
    });
    raceBox.replaceChildren(...lanes.map((l) => l.box), h('div.race-result'));
    // generate the same (greedy) tokens both ways
    const seqA = [...prompt], seqB = [...prompt];
    await resetSession('race-a');
    for (let n = 0; n < N_NEW && alive; n++) {
      const r = await evaluate(seqA, { session: 'race-a' });
      lanes[0].ms += r.stats.ms; lanes[0].work += r.stats.processed;
      let best = 0; for (let i = 1; i < r.logits.length; i++) if (r.logits[i] > r.logits[best]) best = i;
      seqA.push(best);
      lanes[0].done = n + 1;
      paintLane(lanes[0]);
    }
    for (let n = 0; n < N_NEW && alive; n++) {
      const r = await evaluate(seqB, { session: 'race-b', noCache: true });
      lanes[1].ms += r.stats.ms; lanes[1].work += r.stats.processed;
      let best = 0; for (let i = 1; i < r.logits.length; i++) if (r.logits[i] > r.logits[best]) best = i;
      seqB.push(best);
      lanes[1].done = n + 1;
      paintLane(lanes[1]);
      await sleep(0);
    }
    if (!alive) return;
    const ratio = lanes[1].ms / lanes[0].ms;
    raceBox.querySelector('.race-result').replaceChildren(h('div.key-idea', { style: { '--c': 'var(--stage-3)' } }, h('span.key-icon', '⏱'), h('div', html(
      `Both runs wrote the same ${N_NEW} tokens: <i>"${tok.decode(seqA.slice(prompt.length)).replace(/</g, '&lt;')}"</i>.<br>With the cache the model processed <b>${lanes[0].work}</b> token-passes; without it, <b>${lanes[1].work}</b>, making it <b>${fmt(ratio, 1)}× slower</b>. The gap keeps growing with longer texts.`))));
    raceBtn.disabled = false;
    function paintLane(l) {
      l.fill.style.width = `${(l.done / N_NEW) * 100}%`;
      l.info.textContent = `${l.done}/${N_NEW} tokens · ${l.ms.toFixed(0)} ms`;
    }
  }

  // ---------- 4. cost curve
  const curveBox = h('div');
  (function paintCurve() {
    const W = 520, H = 200, P = 34, maxN = 1000;
    const noCache = (n) => n * 10 + (n * (n + 1)) / 2;   // prompt of 10 tokens, n new tokens
    const withCache = (n) => 10 + n;
    const maxY = noCache(maxN);
    const X = (n) => P + (n / maxN) * (W - P - 10);
    const Y = (v) => H - 24 - (v / maxY) * (H - 40);
    const path = (f) => Array.from({ length: 101 }, (_, i) => { const n = i * 10; return `${i ? 'L' : 'M'}${X(n).toFixed(1)} ${Y(f(n)).toFixed(1)}`; }).join(' ');
    curveBox.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="act-plot" style="max-width:620px">
      <line x1="${P}" y1="${H - 24}" x2="${W - 10}" y2="${H - 24}" stroke="#c5cfdd"/><line x1="${P}" y1="10" x2="${P}" y2="${H - 24}" stroke="#c5cfdd"/>
      <path d="${path(noCache)}" stroke="var(--danger)" stroke-width="3" fill="none"/>
      <path d="${path(withCache)}" stroke="var(--stage-3)" stroke-width="3" fill="none"/>
      <text x="${W - 14}" y="${Y(noCache(maxN)) + 16}" text-anchor="end" fill="var(--danger)">without cache: ${Math.round(noCache(maxN) / 1000)}K token-passes</text>
      <text x="${W - 14}" y="${Y(withCache(maxN)) - 8}" text-anchor="end" fill="var(--green-700)">with cache: ${withCache(maxN).toLocaleString()}</text>
      <text x="${(W + P) / 2}" y="${H - 6}" text-anchor="middle">tokens generated → ${maxN}</text>
    </svg>`;
  })();

  root.append(section({
    meta,
    title: 'Context window and KV cache',
    lede: 'Each new token looks back at <b>all</b> previous tokens. That raises two questions: how far back can a model look, and how does it avoid redoing the same work every step?',
    children: [
      explain(
        `<p>The <span class="term" data-term="context-window">context window</span> is the maximum number of tokens a model can consider at once: your prompt, the conversation history, and its own answer so far. GPT-2\'s is just 1,024 tokens (about 750 English words). Anything beyond that is simply invisible to it.</p>
         <p>The <b>KV cache</b> is a speed trick: the Keys and Values each token computed in the attention layers (Stage 2) never change, so the model stores them and only computes them once for each new token.</p>`,
        'Context window = the size of a desk: only the pages on the desk can be read; older pages fall off the edge. KV cache = sticky notes summarising each page you\'ve already read, so you never have to re-read a page from scratch.',
      ),
      card({
        title: 'How much fits? The token tax returns',
        sub: 'A fixed-size window holds far less text in languages that need more tokens. Switch tokenizers to see how bigger, fairer vocabularies help.',
        badges: [badge('real', 'Token counts computed live with the real tokenizers.')],
        children: [h('div.row', { style: { marginBottom: '12px' } }, seg), fitBox],
      }),
      card({
        title: 'Context windows have exploded',
        sub: 'Log scale: each gridline is 10× more. From 1,024 tokens in 2019 to a million or more today.',
        badges: [badge('real', 'Published context lengths at each model\'s release.')],
        children: [winBox],
      }),
      card({
        title: 'Race: with vs. without the KV cache',
        sub: `GPT-2 writes the same ${N_NEW} tokens twice, live: once reusing its cached keys/values, once recomputing the whole text at every step.`,
        badges: [badge('real', 'Real timings from the GPT-2 engine running in your browser.'), badge('live')],
        children: [raceBtn, h('div', { style: { height: '14px' } }), raceBox],
      }),
      card({
        title: 'Why it matters more for long texts',
        sub: 'Total tokens pushed through the network to generate n tokens after a 10-token prompt.',
        badges: [badge('real', 'Exact counts from the formula; not a measurement.')],
        children: [curveBox, h('p.small', { style: { marginTop: '8px' } }, html('Without a cache, step n re-processes all n earlier tokens, so total work grows with n² (<i>quadratic</i>). With the cache, each step processes just one new token (<i>linear</i>). Attention itself still has to look at every cached key, which is why very long contexts remain expensive.'))],
      }),
      deeper('The catch: the cache costs memory', `
        <p>For every token, every layer stores a key and a value vector. For GPT-2: 2 × 12 layers × 768 numbers × 4 bytes ≈ <b>74 KB per token</b>, or 75 MB for a full 1,024-token window. A large model such as Llama 3 70B stores about <b>0.33 MB per token</b> (80 layers, using a memory-saving trick called grouped-query attention), so a 128K-token conversation needs roughly <b>40 GB</b> just for the cache. That\'s a big reason long conversations are expensive to serve.</p>`),
      deeper('"Lost in the middle"', `
        <p>A big window doesn\'t guarantee the model uses it well. Researchers (Liu et al., 2023, <i>"Lost in the Middle"</i>) found models are best at using information at the very <b>beginning</b> or <b>end</b> of a long context, and worse at facts buried in the middle. Bigger windows help, but attention is still a limited resource.</p>`),
      quiz({
        q: 'Why does the token tax matter for context windows?',
        options: [
          ['It doesn\'t: the window is measured in words', false, 'Windows are measured in tokens, not words.'],
          ['Languages that need more tokens fit less text into the same window', true, 'Exactly. A 1,024-token window holds far fewer Tamil or Hindi sentences than English ones.'],
          ['Non-English text is stored in a separate window', false, 'All text shares the same token budget.'],
        ],
      }),
      keyIdea('<p><b>Stage 3 complete!</b> You\'ve now seen the entire journey: text → tokens → embeddings → attention & MLP layers → logits → probabilities → sampling → one new token → repeat. One big question remains: <b>where did all those billions of numbers come from?</b> That\'s Stage 4: training.</p>'),
    ],
  }));

  paintFit();
  const raceCard = root.querySelectorAll('.card')[2];
  const gate = modelGate(() => { gate.replaceWith(h('span')); });
  raceCard.append(gate);
  return () => { alive = false; };
}
