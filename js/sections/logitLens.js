import { h, html, section, explain, card, badge, keyIdea, deeper, showTok, pct, seqColor, seqText, barList, escapeHtml } from '../ui.js';
import { loadJSON } from '../state.js';
import { quiz } from '../quiz.js';

const LAYER_NAMES = ['input', ...Array.from({ length: 12 }, (_, i) => `layer ${i + 1}`)];

export async function render(root, meta) {
  const data = await loadJSON('examples');
  const exs = data.examples;
  let ex = exs.find((e) => e.id === 'cat');
  let layerIdx = 12;
  let timer = null;

  const exSelect = h('select.select', exs.map((e) => h('option', { value: e.id }, e.text.length > 50 ? e.text.slice(0, 48) + '…' : e.text)));
  exSelect.addEventListener('change', () => { ex = exs.find((e) => e.id === exSelect.value); paint(); });
  const slider = h('input', { type: 'range', min: 0, max: 12, value: layerIdx });
  const sliderOut = h('output');
  slider.addEventListener('input', () => { layerIdx = +slider.value; paintBig(); markRow(); });

  const guess = h('div.guess-display');
  const top5 = h('div');
  const tableBox = h('div', { style: { overflowX: 'auto' } });
  const contextLine = h('p');

  function paintBig() {
    slider.value = layerIdx;
    sliderOut.textContent = LAYER_NAMES[layerIdx];
    const last = ex.logitLens[layerIdx][ex.tokens.length - 1];
    guess.textContent = showTok(last[0][0]);
    guess.style.color = last[0][1] > 0.15 ? 'var(--green-700)' : last[0][1] > 0.05 ? 'var(--teal-700)' : 'var(--text-3)';
    top5.replaceChildren(barList(last.map(([t, p], i) => ({ label: `"${showTok(t)}"`, value: p, highlight: i === 0 })), { max: Math.max(0.2, last[0][1]), labelWidth: 110, color: 'var(--stage-2)' }));
    contextLine.innerHTML = `<span class="muted">"${escapeHtml(ex.text)}</span> <b style="color:var(--stage-2)">${escapeHtml(showTok(last[0][0]))}</b>"`;
  }

  function paintTable() {
    const n = ex.tokens.length;
    const table = h('table.lens-table');
    table.append(h('thead', h('tr', h('th', ''), ...ex.tokens.map((t) => h('th', showTok(t))))));
    const body = h('tbody');
    for (let L = 12; L >= 0; L--) {
      body.append(h('tr', { dataset: { l: L }, onmouseenter: () => { layerIdx = L; paintBig(); markRow(); } },
        h('td.layer', LAYER_NAMES[L]),
        ...Array.from({ length: n }, (_, p) => {
          const [tok, prob] = ex.logitLens[L][p][0];
          const next = ex.tokens[p + 1];
          const correct = next !== undefined && tok === next;
          return h('td', {
            style: { background: seqColor(Math.min(1, prob * 1.6)), color: seqText(prob * 1.6), fontWeight: correct ? 800 : 400, textDecoration: correct ? 'underline' : 'none' },
            'data-tip': `After "${escapeHtml(showTok(ex.tokens[p]))}" at ${LAYER_NAMES[L]}:<br>${ex.logitLens[L][p].map(([t, pp]) => `"${escapeHtml(showTok(t))}" ${pct(pp)}`).join('<br>')}${next !== undefined ? `<br><i>actual next token: "${escapeHtml(showTok(next))}"</i>` : ''}`,
          }, showTok(tok).slice(0, 9));
        })));
    }
    table.append(body);
    tableBox.replaceChildren(table);
    markRow();
  }
  function markRow() { tableBox.querySelectorAll('tbody tr').forEach((tr) => tr.classList.toggle('on', +tr.dataset.l === layerIdx)); }
  function paint() { exSelect.value = ex.id; paintBig(); paintTable(); }

  const playBtn = h('button.btn', { onclick: () => {
    if (timer) { clearInterval(timer); timer = null; playBtn.textContent = '▶ Play through the layers'; return; }
    layerIdx = 0; paintBig(); markRow();
    playBtn.textContent = '⏸ Pause';
    timer = setInterval(() => {
      if (layerIdx >= 12) { clearInterval(timer); timer = null; playBtn.textContent = '▶ Play through the layers'; return; }
      layerIdx++; paintBig(); markRow();
    }, 900);
  } }, '▶ Play through the layers');

  root.append(section({
    meta,
    title: 'Layer by layer: the logit lens',
    lede: 'What does the model "think" the next word is after layer 1? Layer 6? Layer 12? Because the residual stream is shared, we can decode it at every layer and watch the prediction <b>form</b>.',
    children: [
      explain(
        `<p>Normally only the final layer\'s output is turned into a prediction. The <span class="term" data-term="logit-lens">logit lens</span> is a research trick: apply that same final step to the <i>middle</i> layers too. It\'s a bit like reading someone\'s rough drafts.</p>
         <p>Typically, early layers guess something generic, middle layers start to grasp the context, and late layers commit to a specific answer.</p>`,
        'Watching a photo develop in a darkroom (or a slow-loading image online). It starts as a blur, shapes appear, and finally the details snap into focus.',
      ),
      card({
        title: 'Watch the prediction sharpen',
        sub: 'Slide through the layers to see GPT-2\'s best guess for the next token at each depth.',
        badges: [badge('real', 'Logit-lens decoding of real GPT-2 hidden states (final LayerNorm + unembedding applied at every layer).')],
        children: [
          h('div.row.between', { style: { marginBottom: '14px' } }, h('div.row', h('span.label-sm', 'Sentence'), exSelect), playBtn),
          h('div.slider-row', { style: { marginBottom: '16px' } }, h('span.label-sm', 'Read after'), slider, sliderOut),
          h('div.lens-big',
            h('div.stack', h('div.label-sm', 'Best guess for the next token'), guess, contextLine),
            h('div', h('div.label-sm', 'Top 5 guesses'), h('div', { style: { height: '8px' } }), top5)),
        ],
      }),
      card({
        title: 'Every position, every layer',
        sub: 'Each column is a position in the sentence; each cell shows what the model would predict comes <b>after</b> that token, at that layer (darker = more confident). <u><b>Bold underlined</b></u> = matches the real next word. Hover any cell for the top 5.',
        badges: [badge('real')],
        children: [tableBox],
      }),
      deeper('What to notice', `
        <ul>
          <li><b>"The cat sat on the"</b>: early layers keep guessing " same" (a generic word that often follows " the"); from about layer 9 the model commits to <b>" floor"</b>. GPT-2\'s top answers are floor, bed, couch, ground. You might have expected "mat", but that\'s a nursery-rhyme pattern, and GPT-2 learned from web text, where cats sit on floors and couches.</li>
          <li><b>"Mr and Mrs … Mr and Mrs"</b>: in layers 2–5 the model guesses <b>" Weasley"</b>, so it recognises Harry Potter-style text! Then from layer 8 it switches to <b>" D"</b> (the start of "Dursley"), copying from earlier in the text once the induction heads you saw before have done their work.</li>
          <li><b>"The Eiffel Tower is located in the city of"</b>: watch the guesses wander through " England", " Rome" and " London" before <b>" Paris"</b> wins in the last layers, where the MLPs supply the fact.</li>
          <li><b>The Spanish sentence</b>: GPT-2 barely knows Spanish, so its guesses stay weak and scattered: another face of the language gap from Stage 1.</li>
        </ul>
        <p>The bottom <b>"input"</b> row is mostly noise: no layer has run yet, so the "guesses" are just echoes of each token\'s own embedding. Fun detail: in the middle layers, after "Mr and <b>Mrs</b>", GPT-2 guesses <b>" Clinton"</b> and <b>" Hillary"</b>. That\'s a trace of how often "Mrs Clinton" appeared in its 2019 web training data.</p>
        <p>The logit lens is approximate: middle layers were never trained to be read this way, so early-layer guesses can look odd. Researchers have built improved versions (e.g. the "tuned lens").</p>`),
      quiz({
        q: 'GPT-2 predicts " floor" (7.6%) instead of " mat" after "The cat sat on the". What does that tell us?',
        options: [
          ['The model is broken', false, 'It isn\'t: floor, bed and couch are all perfectly sensible continuations.'],
          ['Predictions reflect patterns in the training data, not what a human "expects"', true, 'Exactly. The model learned from web text, and "the cat sat on the mat" is a classic English example sentence, not the most common pattern online.'],
          ['The model always picks the shortest word', false, 'No. It picks by learned probability.'],
        ],
      }),
      keyIdea('<p><b>Stage 2 complete!</b> Your sentence has been read (Stage 1) and processed through 12 layers of attention and MLPs (Stage 2). The last token\'s final vector now holds the model\'s "opinion" about what comes next. <b>Stage 3</b> turns that opinion into an actual word.</p>'),
    ],
  }));
  paint();
  return () => clearInterval(timer);
}
