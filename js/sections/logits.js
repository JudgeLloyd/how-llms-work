import { h, html, section, explain, card, badge, keyIdea, deeper, vectorStrip, barList, showTok, pct, fmt, softmax, escapeHtml } from '../ui.js';
import { state, getTokenizer } from '../state.js';
import { modelGate, evaluate, softmaxT, topIndices } from '../model/client.js';
import { quiz } from '../quiz.js';

export async function render(root, meta) {
  const tok = await getTokenizer('gpt2');
  const input = h('input.text-input', { value: state.sentence, maxlength: 200, 'aria-label': 'Prompt' });
  const runBtn = h('button.btn.primary', { onclick: () => run() }, 'Run GPT-2 ▸');
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
  const status = h('span.small.muted');

  const vecBox = h('div');
  const scoreBox = h('div');
  const histBox = h('div');
  const realProbBox = h('div');
  const coverBox = h('div');
  const toyBox = h('div');
  const liveArea = h('div.stack', { style: { gap: '22px' } });
  let last = null;

  async function run() {
    const text = input.value;
    const ids = tok.encode(text);
    if (!ids.length) { status.textContent = 'Type something first.'; return; }
    runBtn.disabled = true;
    status.textContent = 'Running…';
    const r = await evaluate(ids, { session: 'logits' });
    runBtn.disabled = false;
    status.textContent = `${ids.length} tokens · ${r.stats.ms.toFixed(0)} ms`;
    last = { r, ids, text };
    paint();
  }

  function paint() {
    const { r, text } = last;
    const logits = r.logits;
    const probs = softmaxT(logits, 1);
    const top = topIndices(probs, 1000);
    const name = (i) => showTok(tok.decode([i]));

    // 1. final vector
    vecBox.replaceChildren(
      h('p', html(`After 12 layers, the vector of the <b>last</b> token ("${escapeHtml(name(last.ids.at(-1)))}") is all the model uses to predict what comes next. Here are its first 64 of 768 numbers:`)),
      vectorStrip(Array.from(r.final.slice(0, 64)), { cell: 11, height: 26 }),
    );

    // 2. a sample of scores: best, middle, worst
    let minI = 0;
    for (let i = 1; i < logits.length; i++) if (logits[i] < logits[minI]) minI = i;
    const sorted = Array.from(logits).sort((a, b) => b - a);
    const median = sorted[Math.floor(sorted.length / 2)];
    const rows = [
      ...top.slice(0, 6).map((i) => ({ i, tag: 'top' })),
      ...[top[99], top[999]].map((i) => ({ i, tag: 'mid' })),
      { i: minI, tag: 'worst' },
    ];
    const lo = logits[minI], hi = logits[top[0]];
    scoreBox.replaceChildren(
      h('div.score-list', rows.map(({ i, tag }) => h('div.score-row' + (tag === 'worst' ? '.worst' : ''),
        h('span.mono', `"${name(i)}"`),
        h('span.score-track', h('i', { style: { left: '0', width: `${((logits[i] - lo) / (hi - lo)) * 100}%`, background: tag === 'worst' ? 'var(--danger)' : tag === 'mid' ? 'var(--border-strong)' : 'var(--stage-3)' } })),
        h('span.mono.small', fmt(logits[i], 2)),
        h('span.small.muted', tag === 'top' ? `rank ${top.indexOf(i) + 1}` : tag === 'mid' ? `rank ${top.indexOf(i) + 1}` : 'last place')))),
      h('p.small.muted', { style: { marginTop: '8px' } }, html(`The <b>median</b> score across all 50,257 tokens is ${fmt(median, 2)}. Scores are relative: only the differences matter.`)),
    );

    // 3. histogram of all logits
    const bins = 60, counts = new Array(bins).fill(0);
    for (let i = 0; i < logits.length; i++) counts[Math.min(bins - 1, Math.floor(((logits[i] - lo) / (hi - lo + 1e-9)) * bins))]++;
    const cmax = Math.max(...counts);
    histBox.replaceChildren(
      h('div.mini-bars', { style: { height: '110px', alignItems: 'flex-end', gap: '1px' } }, counts.map((c, b) => h('i', {
        style: { height: `${c ? Math.max(3, (Math.log1p(c) / Math.log1p(cmax)) * 100) : 0}%`, background: b >= bins - 3 ? 'var(--stage-3)' : 'var(--blue-300)' },
        'data-tip': `${c.toLocaleString()} tokens with a score of ${fmt(lo + (b / bins) * (hi - lo), 1)} to ${fmt(lo + ((b + 1) / bins) * (hi - lo), 1)}`,
      }))),
      h('div.row.between.small.muted', h('span', `← lowest score (${fmt(lo, 1)})`), h('span', `highest (${fmt(hi, 1)}) →`)),
      h('p.small.muted', 'Log scale. A huge crowd of tokens get middling scores; only a handful (green) stand out at the top.'),
    );

    // 4. real probabilities + coverage
    realProbBox.replaceChildren(barList(top.slice(0, 12).map((i, k) => ({ label: `"${name(i)}"`, value: probs[i], highlight: k === 0 })), { labelWidth: 110, color: 'var(--stage-3)' }));
    const cum = (n) => top.slice(0, n).reduce((s, i) => s + probs[i], 0);
    coverBox.replaceChildren(h('div.stat-row', [1, 10, 100, 1000].map((n) => h('div.stat', { style: { '--c': 'var(--stage-3)' } }, h('b', pct(cum(n), 0)), h('span', `of the probability is in the top ${n.toLocaleString()} token${n > 1 ? 's' : ''}`)))));

    // toy softmax prefilled with the real top-5 logits
    buildToy(top.slice(0, 5).map((i) => ({ label: name(i), logit: logits[i] })), text);
  }

  // ---------- toy softmax playground
  function buildToy(items) {
    const sliders = [];
    const bars = h('div');
    const paintToy = () => {
      const ps = softmax(items.map((it) => it.logit));
      bars.replaceChildren(barList(items.map((it, k) => ({ label: `"${it.label}"`, value: ps[k], highlight: ps[k] === Math.max(...ps) })), { max: 1, labelWidth: 100, color: 'var(--stage-3)' }));
      sliders.forEach((s, k) => { s.out.textContent = fmt(items[k].logit, 2); });
    };
    const base = Math.min(...items.map((i) => i.logit));
    const rows = items.map((it, k) => {
      const inp = h('input', { type: 'range', min: (base - 4).toFixed(1), max: (base + 10).toFixed(1), step: 0.05, value: it.logit });
      const out = h('output');
      inp.addEventListener('input', () => { items[k].logit = +inp.value; paintToy(); });
      sliders.push({ inp, out });
      return h('div.slider-row', h('span.mono', { style: { minWidth: '90px' } }, `"${it.label}"`), inp, out);
    });
    toyBox.replaceChildren(h('div.grid-2', h('div.stack', h('div.label-sm', 'Scores (logits): drag them'), ...rows), h('div', h('div.label-sm', 'Probabilities after softmax'), h('div', { style: { height: '8px' } }), bars)));
    paintToy();
  }

  root.append(section({
    meta,
    title: 'From numbers to a prediction: logits and probabilities',
    lede: 'Stage 3 is where the model finally <b>writes</b>. Its final vector gets turned into a score for every one of the 50,257 tokens it knows, and the scores become probabilities.',
    children: [
      explain(
        `<p>The final vector is compared against <b>every token\'s embedding</b> (the same table from Stage 1!) with a dot product. The more the final vector "points the same way" as a token\'s embedding, the higher that token\'s score. These raw scores are called <span class="term" data-term="logit">logits</span>.</p>
         <p>Then <span class="term" data-term="softmax">softmax</span> turns the 50,257 logits into probabilities that add up to 100%, the model\'s confidence for each possible next token.</p>`,
        'A talent show with 50,257 contestants. The final vector is the judge\'s taste. Every contestant gets a score for how well they match it, and the scores are then converted into each contestant\'s % chance of winning.',
      ),
      card({
        title: 'Run the real model',
        sub: 'This is <b>GPT-2 running live in your browser</b>, on a JavaScript engine built for this project (no server, no internet). Type any prompt.',
        badges: [badge('real', 'The real GPT-2 weights, compressed to 8 bits so they fit in a browser. Probabilities can differ from the full-precision model by a percent or two; see "Go deeper" below.'), badge('live')],
        children: [h('div.row', input, runBtn), h('div', { style: { marginTop: '8px' } }, status)],
      }),
      liveArea,
      deeper('Why does the live model say " bed" when Stage 2 said " floor"?', `
        <p>The Stage 2 data came from the full GPT-2 (32-bit numbers). The live model here uses <b>8-bit numbers</b> so it fits in a browser (140 MB instead of 500 MB). That rounding shifts each score by up to about ±0.5. For "The cat sat on the", " floor" and " bed" were only 0.15 apart, so compression is enough to swap them.</p>
        <p>This is called <b>quantization</b>, and real companies do the same thing to run models on phones and laptops: a little accuracy is traded for a lot less memory. We tested this engine against PyTorch (the standard AI library) loaded with the same compressed weights, and the results matched. So the difference comes from the compression, not from the JavaScript.</p>`),
      deeper('The math', `
        <div class="formula">logit<sub>i</sub> = final_vector · embedding<sub>i</sub>          p<sub>i</sub> = e<sup>logit<sub>i</sub></sup> / Σ<sub>j</sub> e<sup>logit<sub>j</sub></sup></div>
        <p>GPT-2 reuses its input embedding table as the output table ("weight tying"), so the same 768 numbers that describe " cat" going <i>in</i> also decide how likely " cat" is to come <i>out</i>. Because of the exponential, every +1 in a logit multiplies that token\'s odds by e ≈ 2.72.</p>`),
      quiz({
        q: 'If token A has a logit 2 points higher than token B, how much more likely is A?',
        options: [
          ['2 times', false, 'Softmax uses an exponential, not a ratio.'],
          ['About 7.4 times (e²)', true, 'Right: e² ≈ 7.39. Small differences in scores become big differences in probability.'],
          ['It depends only on A\'s logit', false, 'Probabilities depend on the differences between all the logits.'],
        ],
      }),
      keyIdea('<p>The model\'s output isn\'t a word. It\'s a <b>probability distribution over all 50,257 tokens</b>. Choosing one actual token from it is a separate step, with knobs you can turn: next section.</p>'),
    ],
  }));

  liveArea.append(modelGate(() => {
    liveArea.replaceChildren(
      card({ title: '1 · The final vector', badges: [badge('real'), badge('live')], children: [vecBox] }),
      card({ title: '2 · A score for every token', sub: 'A sample of the 50,257 logits: the best few, rank 100, rank 1,000, and the very worst.', badges: [badge('real'), badge('live')], children: [scoreBox] }),
      card({ title: 'All 50,257 scores at once', sub: 'How many tokens received each score.', badges: [badge('real'), badge('live')], children: [histBox] }),
      card({ title: '3 · Softmax playground', sub: 'Pre-filled with the real top-5 scores. Drag a score up by just 1 or 2 points and watch its probability jump. That\'s the exponential at work.', badges: [badge('real', 'Starts from the real logits; the math is exact.')], children: [toyBox] }),
      card({ title: '4 · The real probabilities', sub: 'The model\'s actual next-token distribution for your prompt.', badges: [badge('real'), badge('live')], children: [realProbBox, h('div', { style: { height: '14px' } }), coverBox] }),
    );
    run();
  }));
}
