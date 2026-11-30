import { h, html, section, explain, card, badge, keyIdea, deeper, showTok, pct, fmt, barList, sleep, clamp, escapeHtml } from '../ui.js';
import { state, getTokenizer } from '../state.js';
import { modelGate, evaluate, filteredDistribution, sample, softmaxT, topIndices } from '../model/client.js';
import { quiz } from '../quiz.js';

const STAGES = [
  ['read', '① Read', 'All tokens so far go through the 12 layers (new ones only, thanks to the KV cache)'],
  ['predict', '② Predict', 'Final vector → 50,257 probabilities'],
  ['pick', '③ Pick', 'Roll the weighted dice (temperature / top-p)'],
  ['append', '④ Append', 'Add the chosen token to the text, then go back to ①'],
];

export async function render(root, meta) {
  const tok = await getTokenizer('gpt2');
  const name = (i) => showTok(tok.decode([i]));
  const S = { t: 0.8, p: 0.95, delay: 350, max: 40 };
  let promptIds = [];
  let gen = [];          // [{ id, p, top: [[id, p]...], forced }]
  let selected = null;
  let running = false;
  let alive = true;
  let lastStats = null;

  const input = h('textarea.text-input', { rows: 2, maxlength: 300, 'aria-label': 'Prompt' }, state.sentence);
  const textBox = h('div.gen-text');
  const loopBox = h('div.gen-loop');
  const stepBox = h('div');
  const statsBox = h('div.stat-row');
  const statusLine = h('div.small.muted', { style: { minHeight: '20px' } });

  const tS = h('input', { type: 'range', min: 0, max: 2, step: 0.05, value: S.t });
  const pS = h('input', { type: 'range', min: 0.1, max: 1, step: 0.01, value: S.p });
  const dS = h('input', { type: 'range', min: 0, max: 1200, step: 50, value: S.delay });
  const tO = h('output'), pO = h('output'), dO = h('output');
  const syncOut = () => { tO.textContent = S.t === 0 ? '0 (greedy)' : fmt(S.t, 2); pO.textContent = S.p >= 1 ? 'off' : fmt(S.p, 2); dO.textContent = S.delay ? `${S.delay} ms` : 'max'; };
  tS.addEventListener('input', () => { S.t = +tS.value; syncOut(); });
  pS.addEventListener('input', () => { S.p = +pS.value; syncOut(); });
  dS.addEventListener('input', () => { S.delay = +dS.value; syncOut(); });
  syncOut();

  const stepBtn = h('button.btn', { onclick: () => step() }, '+1 token');
  const playBtn = h('button.btn.primary', { onclick: () => (running ? stop() : play()) }, '▶ Generate');
  const resetBtn = h('button.btn', { onclick: () => reset() }, '↺ Reset');

  // loop diagram
  function paintLoop(active) {
    loopBox.replaceChildren(...STAGES.map(([key, title, desc], i) => [
      h('div.loop-node' + (active === key ? '.on' : ''), h('b', title), h('small', desc)),
      i < STAGES.length - 1 ? h('span.loop-arrow', '→') : h('span.loop-arrow.back', '↺'),
    ]).flat());
  }

  function reset() {
    stop();
    promptIds = tok.encode(input.value);
    gen = [];
    selected = null;
    paintText();
    paintStep();
    paintLoop(null);
    statusLine.textContent = promptIds.length ? `Prompt: ${promptIds.length} tokens. Press "+1 token" or "Generate".` : 'Type a prompt first.';
  }
  input.addEventListener('change', reset);

  function paintText() {
    const chips = [];
    promptIds.forEach((id) => chips.push(h('span.gtok.prompt', name(id))));
    gen.forEach((g, k) => chips.push(h('button.gtok' + (k === selected ? '.sel' : '') + (g.forced ? '.forced' : ''), {
      type: 'button',
      style: { background: `color-mix(in srgb, var(--green-500) ${Math.round(15 + clamp(g.p, 0, 1) * 70)}%, white)` },
      'data-tip': `step ${k + 1}: "${escapeHtml(name(g.id))}" was picked with ${pct(g.p)} probability${g.forced ? ' (you chose it)' : ''}<br>Click to see the alternatives`,
      onclick: () => { selected = k; paintText(); paintStep(); },
    }, name(g.id))));
    if (running) chips.push(h('span.gtok.cursor', '▍'));
    textBox.replaceChildren(...chips);
  }

  function paintStep() {
    const k = selected ?? gen.length - 1;
    const g = gen[k];
    if (!g) { stepBox.replaceChildren(h('p.muted', 'The candidates for each step will appear here.')); return; }
    stepBox.replaceChildren(
      h('div.label-sm', `Step ${k + 1}: what could come next`),
      h('div', { style: { height: '8px' } }),
      barList(g.top.map(([id, p]) => ({ label: `"${name(id)}"`, value: p, highlight: id === g.id, color: id === g.id ? 'var(--stage-3)' : 'var(--green-300)' })), { labelWidth: 110 }),
      h('div.small.muted', { style: { margin: '8px 0' } }, html(`Picked <b>"${escapeHtml(name(g.id))}"</b>${g.forced ? ' (your choice)' : ` (${pct(g.p)} chance)`}. <b>Click any other candidate</b> to take that path instead; the text after it will be rewritten.`)),
      h('div.chip-row', g.top.filter(([id]) => id !== g.id).slice(0, 7).map(([id]) => h('button.chip', { onclick: () => branch(k, id) }, `→ "${name(id)}"`))),
    );
  }

  async function branch(k, id) {
    stop();
    await sleep(30);
    const old = gen[k];
    gen = gen.slice(0, k);
    const pAlt = old.top.find(([i]) => i === id)?.[1] ?? 0;
    gen.push({ id, p: pAlt, top: old.top, forced: true });
    selected = null;
    paintText();
    paintStep();
    statusLine.textContent = `Branched at step ${k + 1}. Press Generate to continue down the new path.`;
  }

  async function step() {
    if (!promptIds.length) reset();
    if (!promptIds.length) return false;
    const seq = [...promptIds, ...gen.map((g) => g.id)];
    if (seq.length >= 1024) { statusLine.textContent = 'Context window full (1,024 tokens).'; return false; }
    const anim = running && S.delay > 0;
    paintLoop('read');
    if (anim) await sleep(S.delay * 0.25);
    const r = await evaluate(seq, { session: 'gen' });
    lastStats = r.stats;
    paintLoop('predict');
    if (anim) await sleep(S.delay * 0.25);
    const d = filteredDistribution(r.logits, { temperature: S.t, topP: S.p });
    const id = sample(d.probs);
    // show the model's own (temperature 1) probabilities, so alternatives stay visible even in greedy mode
    const base = softmaxT(r.logits, 1);
    const top = topIndices(base, 10).map((i) => [i, base[i]]);
    paintLoop('pick');
    if (anim) await sleep(S.delay * 0.25);
    if (id === 50256) { statusLine.textContent = 'The model picked <|endoftext|>: it thinks the text is finished.'; paintLoop(null); return false; }
    gen.push({ id, p: base[id], top });
    selected = null;
    paintLoop('append');
    paintText();
    paintStep();
    paintStats();
    if (anim) await sleep(S.delay * 0.25);
    return true;
  }

  function paintStats() {
    if (!lastStats) return;
    const total = promptIds.length + gen.length;
    statsBox.replaceChildren(
      h('div.stat', { style: { '--c': 'var(--stage-3)' } }, h('b', gen.length), h('span', 'tokens generated')),
      h('div.stat', h('b', `${lastStats.ms.toFixed(0)} ms`), h('span', `for the last step (${lastStats.processed} new token${lastStats.processed > 1 ? 's' : ''} processed)`)),
      h('div.stat', h('b', lastStats.reused), h('span', 'earlier tokens reused from the KV cache')),
      h('div.stat', h('b', `${total} / 1,024`), h('span', 'context window used')),
    );
  }

  async function play() {
    if (!promptIds.length) reset();
    running = true;
    playBtn.textContent = '⏸ Stop';
    stepBtn.disabled = true;
    statusLine.textContent = 'Generating…';
    let n = 0;
    while (running && alive && n < S.max) {
      const ok = await step();
      if (!ok) break;
      n++;
    }
    stop();
  }
  function stop() {
    if (running && gen.length && statusLine.textContent === 'Generating…') statusLine.textContent = `${gen.length} tokens generated. Click any green token to see the alternatives.`;
    running = false;
    playBtn.textContent = '▶ Generate';
    stepBtn.disabled = false;
    paintLoop(null);
    paintText();
  }

  const examples = ['Once upon a time, there was a little', 'The best way to learn a new language is', 'Breaking news: scientists have discovered', 'My favorite food is', 'def fibonacci(n):'];

  root.append(section({
    meta,
    title: 'The generation loop: writing one token at a time',
    lede: 'An LLM never writes a whole sentence at once. It predicts <b>one</b> token, adds it to the text, and runs the entire model again. Watch real GPT-2 do it, and steer it yourself.',
    children: [
      explain(
        `<p>This loop is called <span class="term" data-term="autoregressive">autoregressive</span> generation. Every word in a chatbot answer was produced by one complete pass through everything you\'ve seen so far: tokenize → embed → 12 layers → probabilities → pick → append → repeat.</p>
         <p>A key consequence: the model <b>can\'t go back</b>. Once a token is picked, all future tokens build on it, even if it was an unlucky roll. Try branching below to see how one different word changes everything after it.</p>`,
        'A "story chain" game where each person adds one word. Every player sees the whole story so far, adds the most fitting next word, and passes it on. No one plans the ending; it emerges one word at a time.',
      ),
      card({
        title: 'Live generation with GPT-2',
        sub: 'Token colour = how confident the model was in the token it picked (darker green = more likely). <b>Click any generated token</b> to see the alternatives it beat, and branch.',
        badges: [badge('real'), badge('live')],
        children: [
          h('div.chip-row', { style: { marginBottom: '8px' } }, examples.map((ex) => h('button.chip', { onclick: () => { input.value = ex; reset(); } }, ex))),
          input,
          h('div.row', { style: { margin: '12px 0' } }, stepBtn, playBtn, resetBtn, h('span.spacer'), statusLine),
          h('div.grid-3', { style: { marginBottom: '14px' } },
            h('div.slider-row', h('span.label-sm', 'Temp'), tS, tO),
            h('div.slider-row', h('span.label-sm', 'Top-p'), pS, pO),
            h('div.slider-row', h('span.label-sm', 'Speed'), dS, dO)),
          loopBox,
          h('div', { style: { height: '14px' } }),
          textBox,
          h('div', { style: { height: '14px' } }),
          h('div.grid-2', stepBox, h('div', statsBox)),
        ],
      }),
      deeper('Why answers stream in word by word', `
        <p>When ChatGPT or Claude "types" its answer, that\'s not a visual effect: each token really is computed one after another, exactly like this loop. Each step for GPT-2 here takes ~50 ms on your computer. Huge models on specialised chips take a similar time per token, despite being thousands of times bigger, because they run on hardware built for massive parallel math.</p>
        <p>Chatbots stop when they generate a special <b>end-of-text</b> token (GPT-2\'s is <code>&lt;|endoftext|&gt;</code>, ID 50256) or hit a length limit.</p>`),
      deeper('What makes small models like GPT-2 ramble?', `
        <p>GPT-2 (2019, 124M parameters) often drifts off-topic, repeats itself, or contradicts itself after a few sentences. Modern assistants are <b>thousands of times larger</b>, trained on far more data, and then fine-tuned to follow instructions (Stage 4). The <i>loop</i> is exactly the same; only the quality of each prediction improved.</p>`),
      quiz({
        q: 'To write a 100-token answer, how many times does the model run its full stack of layers?',
        options: [
          ['Once, for the whole answer', false, 'The model only predicts one token per pass.'],
          ['About 100 times, once per new token', true, 'Right. One pass per token (the KV cache means each pass only processes the newest token).'],
          ['12 times, once per layer', false, 'Each pass goes through all 12 layers; there are about 100 passes.'],
        ],
      }),
      keyIdea('<p>Each loop needs to look back at all earlier tokens. That raises two practical questions: how much text can a model look back at (the <b>context window</b>), and how does it avoid recomputing everything every time (the <b>KV cache</b>)?</p>'),
    ],
  }));

  const gate = modelGate(() => { gate.replaceWith(h('span')); reset(); });
  root.querySelector('.sec-body').prepend(gate);
  paintLoop(null);
  paintStep();
  return () => { alive = false; running = false; };
}
