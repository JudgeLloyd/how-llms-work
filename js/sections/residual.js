import { h, html, section, explain, card, badge, keyIdea, deeper, vectorStrip, showTok, fmt } from '../ui.js';
import { loadJSON } from '../state.js';

const STATE_NAMES = ['embedding', ...Array.from({ length: 11 }, (_, i) => `after layer ${i + 1}`), 'layer 12 + final norm'];

export async function render(root, meta) {
  const data = await loadJSON('examples');
  const exs = data.examples;
  let ex = exs.find((e) => e.id === 'cat');
  let scaleMode = 'per';

  const lanes = h('div.resid-lanes');
  const exSelect = h('select.select', exs.map((e) => h('option', { value: e.id }, e.text.length > 50 ? e.text.slice(0, 48) + '…' : e.text)));
  exSelect.addEventListener('change', () => { ex = exs.find((e) => e.id === exSelect.value); paintLanes(); paintLN(); });
  const scaleSeg = h('div.seg',
    h('button.active', { type: 'button', onclick: (e) => { scaleMode = 'per'; setSeg(e); paintLanes(); } }, 'Colour per row'),
    h('button', { type: 'button', onclick: (e) => { scaleMode = 'shared'; setSeg(e); paintLanes(); } }, 'Shared colour scale'));
  const setSeg = (e) => { scaleSeg.querySelectorAll('button').forEach((b) => b.classList.remove('active')); e.target.classList.add('active'); };

  function paintLanes() {
    const maxAll = Math.max(...ex.resid.flat().map(Math.abs));
    const maxNorm = Math.max(...ex.residNorm);
    lanes.replaceChildren(
      h('div.resid-lane', h('span.nm.small', ''), h('span.small.muted', `First 48 of 768 numbers for the last token, "${showTok(ex.tokens.at(-1))}"`), h('span.small.muted', 'size')),
      ...ex.resid.map((v, i) => h('div.resid-lane',
        h('span.nm', STATE_NAMES[i]),
        // per-row: scale by the 90th percentile so one giant outlier dimension doesn't wash out the rest
        vectorStrip(v, { cell: 11, height: 18, scale: scaleMode === 'per' ? [...v].map(Math.abs).sort((a, b) => a - b)[Math.floor(v.length * 0.9)] : maxAll / 3 }),
        h('span.nrm', { 'data-tip': `Length (norm) of the full 768-number vector: <b>${ex.residNorm[i]}</b>` },
          h('span', { style: { display: 'inline-block', width: `${(ex.residNorm[i] / maxNorm) * 40}px`, height: '8px', background: 'var(--stage-2)', borderRadius: '4px', marginRight: '4px', verticalAlign: 'middle' } }),
          Math.round(ex.residNorm[i]))))
    );
  }

  // ---- LayerNorm demo on REAL numbers
  const lnBox = h('div');
  let lnOn = false;
  const lnLayer = h('input', { type: 'range', min: 0, max: 12, value: 10 });
  const lnOut = h('output');
  lnLayer.addEventListener('input', paintLN);
  const lnBtn = h('button.btn.primary', { onclick: () => { lnOn = !lnOn; lnBtn.textContent = lnOn ? '↺ Undo LayerNorm' : 'Apply LayerNorm ▸'; paintLN(); } }, 'Apply LayerNorm ▸');
  function paintLN() {
    const k = +lnLayer.value;
    lnOut.textContent = STATE_NAMES[k];
    const v = ex.resid[k].slice(0, 32);
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    const std = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length + 1e-5);
    const norm = v.map((x) => (x - mean) / std);
    const shown = lnOn ? norm : v;
    const lim = Math.max(...v.map(Math.abs), 3);
    const scale = lnOn ? 3 : lim;
    lnBox.replaceChildren(
      h('div.mini-bars', h('span.zero'), shown.map((x) => h('i', {
        style: {
          height: `${(Math.abs(x) / scale) * 50}%`,
          transform: x >= 0 ? 'translateY(-50%)' : 'translateY(50%)',
          background: x >= 0 ? 'var(--green-500)' : 'var(--blue-500)',
        },
        'data-tip': fmt(x, 3),
      }))),
      h('div.stat-row', { style: { marginTop: '12px' } },
        h('div.stat', h('b', fmt(lnOn ? 0 : mean, 2)), h('span', 'average')),
        h('div.stat', h('b', fmt(lnOn ? 1 : std, 2)), h('span', 'spread (std. dev.)')),
        h('div.stat', h('b', fmt(Math.max(...shown.map(Math.abs)), 2)), h('span', 'largest value'))),
    );
  }

  root.append(section({
    meta,
    title: 'The residual stream and LayerNorm',
    lede: 'Every token has one running vector that flows through the entire model. Each layer <b>reads</b> from it and <b>writes</b> back into it by adding. This "residual stream" is the model\'s working memory.',
    children: [
      explain(
        `<p>Neither attention nor the MLP <i>replaces</i> a token\'s vector; they each <b>add</b> a small update to it. So after 12 layers, the final vector is: the original embedding + 12 attention updates + 12 MLP updates.</p>
         <p>This design (called a <span class="term" data-term="residual">residual connection</span>) is a big reason deep networks can be trained at all: information from early layers always has a direct highway to the end.</p>`,
        'A conveyor belt carrying a notebook past 24 workers. Nobody throws the notebook away. Each worker reads it, writes a few notes in the margin, and puts it back on the belt. At the end, the notebook contains everyone\'s contributions.',
      ),
      card({
        title: 'Watch one token\'s vector evolve',
        sub: 'Real GPT-2 values for the last token at each stage. Watch how the pattern changes slowly and the vector grows as each layer adds information.',
        badges: [badge('real', 'Hidden states exported from GPT-2.')],
        children: [h('div.row.between', { style: { marginBottom: '12px' } }, h('div.row', h('span.label-sm', 'Sentence'), exSelect), scaleSeg), lanes,
          h('p.small.muted', { style: { marginTop: '10px' } }, 'With "shared colour scale" you can see the numbers grow dramatically in the last layers. A few dimensions get very large, a known quirk of GPT-2.')],
      }),
      card({
        title: 'LayerNorm: keeping numbers under control',
        sub: 'Before attention and before the MLP, each vector is normalised: shift it so the average is 0, then scale it so the spread is 1. Try it on real numbers.',
        badges: [badge('real', 'Real hidden-state values (first 32 dims); the LayerNorm math is real. The learned scale/shift that GPT-2 applies afterwards is left out for clarity.')],
        children: [h('div.slider-row', { style: { marginBottom: '12px' } }, h('span.label-sm', 'Vector from'), lnLayer, lnOut), lnBox, h('div', { style: { marginTop: '12px' } }, lnBtn)],
      }),
      deeper('The math of LayerNorm', `
        <div class="formula">LayerNorm(x) = γ · (x − mean(x)) / std(x) + β</div>
        <p>γ (gain) and β (bias) are learned per dimension. Without normalisation, numbers could explode or vanish as they pass through dozens of layers and training would become unstable. Modern models often use a simpler variant called <b>RMSNorm</b>.</p>`),
      keyIdea('<p>The residual stream is like a shared whiteboard. That means we can <b>peek</b> at it after any layer and ask: "if the model had to answer right now, what would it say?" That\'s the logit lens, and the final stop in Stage 2.</p>'),
    ],
  }));
  paintLanes();
  paintLN();
}
