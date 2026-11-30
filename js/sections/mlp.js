import { h, html, section, explain, card, badge, keyIdea, deeper, showTok, pct, fmt } from '../ui.js';
import { loadJSON } from '../state.js';
import { quiz } from '../quiz.js';

const gelu = (x) => 0.5 * x * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (x + 0.044715 * x ** 3)));
const relu = (x) => Math.max(0, x);

export async function render(root, meta) {
  const data = await loadJSON('examples');
  const exs = data.examples;
  let ex = exs.find((e) => e.id === 'eiffel');
  const NS = 'http://www.w3.org/2000/svg';

  // ---------- network diagram lit by REAL activations
  const netBox = h('div');
  function paintNet() {
    const acts = ex.mlp.first64.slice(0, 28);
    const W = 640, H = 300;
    const inN = 10, outN = 10, hidN = acts.length;
    const yIn = (i) => 40 + i * ((H - 80) / (inN - 1));
    const yHid = (i) => 14 + i * ((H - 28) / (hidN - 1));
    const xIn = 80, xHid = 320, xOut = 560;
    let s = '';
    const maxA = Math.max(...acts, 0.5);
    for (let j = 0; j < hidN; j++) {
      const a = Math.max(0, acts[j]) / maxA;
      for (let i = 0; i < inN; i += 1) s += `<line x1="${xIn}" y1="${yIn(i)}" x2="${xHid}" y2="${yHid(j)}" stroke="#9aa6ba" stroke-opacity="${0.04 + a * 0.12}"/>`;
      for (let i = 0; i < outN; i += 1) s += `<line x1="${xHid}" y1="${yHid(j)}" x2="${xOut}" y2="${yIn(i)}" stroke="#3dbe8b" stroke-opacity="${a * 0.35}"/>`;
    }
    for (let i = 0; i < inN; i++) s += `<circle cx="${xIn}" cy="${yIn(i)}" r="8" fill="#2a93a8"/>`;
    acts.forEach((v, j) => {
      const a = Math.max(0, v) / maxA;
      s += `<circle cx="${xHid}" cy="${yHid(j)}" r="${4 + a * 4}" fill="${v > 0 ? `rgba(61,190,139,${0.25 + a * 0.75})` : '#e3e7ee'}" stroke="${v > 0 ? '#22895f' : '#c5cfdd'}"><title>neuron ${j}: ${fmt(v, 3)}</title></circle>`;
    });
    for (let i = 0; i < outN; i++) s += `<circle cx="${xOut}" cy="${yIn(i)}" r="8" fill="#2a93a8"/>`;
    s += `<text x="${xIn}" y="${H - 4}" text-anchor="middle" font-size="12" fill="var(--text-2)">768 in</text>`;
    s += `<text x="${xHid}" y="${H + 14}" text-anchor="middle" font-size="12" fill="var(--text-2)">3,072 neurons (28 shown)</text>`;
    s += `<text x="${xOut}" y="${H - 4}" text-anchor="middle" font-size="12" fill="var(--text-2)">768 out</text>`;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H + 22}`);
    svg.setAttribute('class', 'mlp-svg');
    svg.innerHTML = s;
    const hist = ex.mlp.histogram;
    const hmax = Math.max(...hist);
    netBox.replaceChildren(
      svg,
      h('div.stat-row', { style: { marginTop: '10px' } },
        h('div.stat', { style: { '--c': 'var(--green-700)' } }, h('b', pct(ex.mlp.fractionActive, 0)), h('span', 'of the 3,072 neurons fire (output > 0)')),
        h('div.stat', h('b', `#${ex.mlp.top[0][0]}`), h('span', `most active neuron (value ${fmt(ex.mlp.top[0][1], 2)})`)),
        h('div.stat', h('b', `Layer ${ex.mlp.layer + 1}`), h('span', `of 12, last token "${showTok(ex.tokens.at(-1))}"`))),
      h('div', { style: { marginTop: '14px' } }, h('div.label-sm', 'Histogram of all 3,072 activations'),
        h('div.mini-bars', { style: { height: '80px', alignItems: 'flex-end' } }, hist.map((c, i) => h('i', {
          style: { height: `${Math.max(2, (Math.log1p(c) / Math.log1p(hmax)) * 100)}%`, background: i < 2 ? '#c5cfdd' : 'var(--green-500)' },
          'data-tip': `${c} neurons with activation ≈ ${fmt(-0.2 + i * 0.1, 1)}…${fmt(-0.1 + i * 0.1, 1)}`,
        }))),
        h('div.row.between.small.muted', h('span', '≈ 0 (silent)'), h('span', 'strongly firing →')),
        h('p.small.muted', 'Log scale. Most neurons sit at or just below zero; a small handful fire strongly. That sparse pattern is typical.')),
    );
  }

  // ---------- activation function plot
  const xSlider = h('input', { type: 'range', min: -40, max: 40, value: 10 });
  const plotBox = h('div');
  function paintPlot() {
    const x0 = +xSlider.value / 10;
    const W = 420, H = 220, sx = (x) => W / 2 + x * 50, sy = (y) => H - 40 - y * 45;
    const path = (f) => Array.from({ length: 161 }, (_, i) => { const x = -4 + i * 0.05; return `${i ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(f(x)).toFixed(1)}`; }).join(' ');
    plotBox.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="act-plot">
      <line x1="0" y1="${sy(0)}" x2="${W}" y2="${sy(0)}" stroke="#c5cfdd"/><line x1="${sx(0)}" y1="0" x2="${sx(0)}" y2="${H}" stroke="#c5cfdd"/>
      <path d="${path(relu)}" stroke="#d48a1c" stroke-width="2.5" fill="none" stroke-dasharray="6 4"/>
      <path d="${path(gelu)}" stroke="#22895f" stroke-width="3" fill="none"/>
      <line x1="${sx(x0)}" y1="${sy(0)}" x2="${sx(x0)}" y2="${sy(gelu(x0))}" stroke="#17223b" stroke-dasharray="2 3"/>
      <circle cx="${sx(x0)}" cy="${sy(gelu(x0))}" r="6" fill="#22895f" stroke="#fff" stroke-width="2"/>
      <circle cx="${sx(x0)}" cy="${sy(relu(x0))}" r="5" fill="#d48a1c" stroke="#fff" stroke-width="2"/>
      <text x="10" y="18">GELU (GPT-2) ━   ReLU ╍</text>
      <text x="${W - 10}" y="${H - 8}" text-anchor="end">input →</text>
    </svg>
    <div class="row small" style="margin-top:6px"><span>input <b class="mono">${fmt(x0, 1)}</b></span><span>→ GELU <b class="mono" style="color:var(--green-700)">${fmt(gelu(x0), 3)}</b></span><span>ReLU <b class="mono" style="color:var(--warn)">${fmt(relu(x0), 2)}</b></span></div>`;
  }
  xSlider.addEventListener('input', paintPlot);

  // ---------- attribution: attention vs MLP per layer
  const dlaBox = h('div');
  function paintDLA() {
    const d = ex.dla;
    const max = Math.max(...d.attn.map(Math.abs), ...d.mlp.map(Math.abs));
    const attnSum = d.attn.reduce((a, b) => a + b, 0), mlpSum = d.mlp.reduce((a, b) => a + b, 0);
    const bar = (v, color) => h('div.dla-bar' + (v < 0 ? '.neg' : ''), { 'data-tip': `push: <b>${fmt(v, 2)}</b>` }, h('i', { style: { width: `${(Math.abs(v) / max) * 100}%`, background: color } }));
    dlaBox.replaceChildren(
      h('p', html(`How much each layer pushed the model toward its top prediction, <b>"${showTok(d.target)}"</b>:`)),
      h('div.dla-chart', h('span.hd', 'Layer'), h('span.hd', { style: { color: 'var(--teal-700)' } }, 'Attention'), h('span.hd', { style: { color: 'var(--green-700)' } }, 'MLP'),
        ...d.attn.flatMap((a, i) => [h('span.mono', `${i + 1}`), bar(a, 'var(--teal-500)'), bar(d.mlp[i], 'var(--green-500)')])),
      h('div.stat-row', { style: { marginTop: '12px' } },
        h('div.stat', { style: { '--c': 'var(--teal-700)' } }, h('b', fmt(attnSum, 1)), h('span', 'total push from attention')),
        h('div.stat', { style: { '--c': 'var(--green-700)' } }, h('b', fmt(mlpSum, 1)), h('span', 'total push from MLPs'))),
    );
  }

  const exSelect = h('select.select', exs.map((e) => h('option', { value: e.id }, e.text.length > 50 ? e.text.slice(0, 48) + '…' : e.text)));
  exSelect.value = ex.id;
  exSelect.addEventListener('change', () => { ex = exs.find((e) => e.id === exSelect.value); paintNet(); paintDLA(); });

  root.append(section({
    meta,
    title: 'Feed-forward (MLP) layers',
    lede: 'After attention gathers context, every token passes <b>on its own</b> through a small neural network. These MLP layers hold about two-thirds of the parameters inside the Transformer blocks, and much of the model\'s knowledge.',
    children: [
      explain(
        `<p>The <span class="term" data-term="mlp">MLP</span> (multi-layer perceptron) does three things to each token\'s vector: <b>expand</b> it from 768 to 3,072 numbers, pass each through an <span class="term" data-term="gelu">activation function</span> that silences most of them, then <b>compress</b> back to 768. Each of the 3,072 middle units is a <span class="term" data-term="neuron">neuron</span>.</p>
         <p>Each neuron acts like a <b>pattern detector</b>: it fires when the vector matches something it learned to look for, and when it fires it adds its own learned "message" back into the stream.</p>`,
        'A huge wall of light switches with sticky notes. Each switch flips on when it recognises a certain situation ("we\'re talking about Paris landmarks"), and its sticky note adds a hint ("…so think France, Eiffel, city") to the token\'s vector.',
      ),
      card({
        title: 'Neurons firing inside GPT-2',
        sub: 'Real activations from GPT-2\'s layer-7 MLP for the last token of the chosen sentence. Green = firing; grey = silent.',
        badges: [badge('real', 'Activations captured from GPT-2 with a forward hook. The input/output circles and connection lines are schematic.')],
        children: [h('div.row', { style: { marginBottom: '10px' } }, h('span.label-sm', 'Sentence'), exSelect), netBox],
      }),
      card({
        title: 'The activation function',
        sub: 'This is what lets neurons act like switches. Drag the input: negative inputs are squashed to (almost) zero, positive inputs pass through.',
        badges: [badge('real', 'Exact GELU formula used by GPT-2.')],
        children: [h('div.grid-2', plotBox, h('div.stack',
          h('div.slider-row', h('span.label-sm', 'Input'), xSlider, h('span')),
          h('p', html('Without a non-linear step like this, stacking layers would be pointless: many linear steps in a row collapse into a single linear step. <b>GELU</b> is a smooth version of <b>ReLU</b> ("keep positives, zero out negatives"). The smoothness makes training work a little better.'))))],
      }),
      card({
        title: 'Who did the work: attention or MLP?',
        sub: 'Each layer\'s attention and MLP add something to the final vector. This measures how much each one pushed toward the predicted word. Compare the <b>Eiffel Tower</b> fact with the <b>"Mr and Mrs"</b> repetition.',
        badges: [badge('real', 'Direct logit attribution computed from real GPT-2 activations (approximation: final LayerNorm scale held fixed).')],
        children: [h('div.chip-row', { style: { marginBottom: '12px' } },
          [['eiffel', 'Eiffel Tower → Paris (a fact)'], ['harry', 'Mr and Mrs → D (copying)'], ['france', 'Capital of France'], ['cat', 'The cat sat on the']].map(([id, label]) =>
            h('button.chip', { onclick: () => { ex = exs.find((e) => e.id === id); exSelect.value = id; paintNet(); paintDLA(); } }, label))),
          dlaBox, h('p.small', { style: { marginTop: '10px' } }, html('For <b>facts</b> ("Eiffel Tower → Paris"), the late <b>MLP</b> layers push hardest. For <b>copying a repeated phrase</b> ("Mr and Mrs → D"), <b>attention</b> dominates, because that\'s the induction heads at work.'))],
      }),
      deeper('MLPs as a key-value memory', `
        <div class="fact-memory" style="margin:8px 0 14px"><div class="k">Key pattern: "Eiffel Tower … located in"</div><div>→</div><div class="v">Value: push toward "Paris"</div></div>
        <p>Researchers (Geva et al., 2021) showed that MLP layers behave like a giant <b>key → value memory</b>. The first matrix holds "keys" (patterns to detect) and the second holds "values" (what to add when the pattern is found). Later work (Meng et al., 2022, "ROME") even <b>edited</b> single facts inside GPT models, for example making the model believe the Eiffel Tower is in Rome, by changing one MLP layer\'s weights.</p>
        <p>A complication: individual neurons often respond to several unrelated things (they are "polysemantic"), because the model stores more concepts than it has neurons. Anthropic\'s interpretability research uses tools called sparse autoencoders to untangle these into cleaner "features".</p>`),
      quiz({
        q: 'What is the main difference between attention and the MLP?',
        options: [
          ['Attention moves information between tokens; the MLP processes each token separately', true, 'Exactly. Attention = communication, MLP = computation.'],
          ['The MLP lets tokens look at future words', false, 'No. No part of a GPT model can look at future tokens.'],
          ['Attention stores facts; the MLP stores word order', false, 'Roughly the reverse: MLPs seem to store much factual knowledge; word order comes from positional information.'],
        ],
      }),
      keyIdea('<p>Attention = tokens <b>communicating</b>. MLP = tokens <b>thinking</b>. Both <i>add</i> their results onto a shared running vector. Let\'s look at that running vector, the residual stream, next.</p>'),
    ],
  }));
  paintNet(); paintPlot(); paintDLA();
}
