import { h, html, section, explain, card, badge, keyIdea, deeper, tokenChips, vectorStrip, canvasHeatmap, seqColor, fmt } from '../ui.js';
import { loadJSON, getExample } from '../state.js';

function sinusoid(pos, d = 64) {
  return Array.from({ length: d }, (_, i) => {
    const k = Math.floor(i / 2);
    const angle = pos / Math.pow(10000, (2 * k) / d);
    return i % 2 === 0 ? Math.sin(angle) : Math.cos(angle);
  });
}

export async function render(root, meta) {
  const pos = await loadJSON('positions');
  const cat = await getExample('cat');

  // ---- 1. order demo
  const orderBox = h('div');
  let withPos = false;
  const sentences = [['dog', 'bites', 'man'], ['man', 'bites', 'dog']];
  function paintOrder() {
    orderBox.replaceChildren(h('div.order-demo', sentences.map((s) => {
      const items = withPos ? s.map((w, i) => `${w} @${i}`) : [...s].sort();
      return h('div',
        h('div.label-sm', `"${s.join(' ')}"`),
        h('div', { style: { height: '6px' } }),
        h('div.bag', tokenChips(items)),
        h('div.small', { style: { marginTop: '6px', color: withPos ? 'var(--real)' : 'var(--danger)', fontWeight: 700 } },
          withPos ? '✓ Different inputs' : '✗ Without positions, the model sees the same bag of vectors'));
    })));
  }
  const posToggle = h('label.toggle', h('input', { type: 'checkbox', onchange: (e) => { withPos = e.target.checked; paintOrder(); } }), 'Add position information');

  // ---- 2. sinusoidal heatmap
  const N = 64;
  const sinM = Array.from({ length: N }, (_, p) => sinusoid(p, 64));
  const sinInfo = h('div.small.muted', { style: { minHeight: '20px' } }, 'Hover the heatmap to read values.');
  const sinCanvas = canvasHeatmap(sinM, { cell: 6, scale: 1, onHover: (r, k, v) => { sinInfo.innerHTML = r == null ? 'Hover the heatmap to read values.' : `position <b>${r}</b>, dimension <b>${k}</b>: value <b>${fmt(v, 3)}</b>`; } });
  sinCanvas.style.width = '384px';
  const posSlider = h('input', { type: 'range', min: 0, max: N - 1, value: 3 });
  const posOut = h('output', '3');
  const posStrip = h('div');
  const paintSin = () => {
    const p = +posSlider.value;
    posOut.textContent = p;
    posStrip.replaceChildren(vectorStrip(sinM[p], { cell: 7, height: 26, scale: 1, label: `pos ${p}` }));
  };
  posSlider.addEventListener('input', paintSin);

  // ---- 3. GPT-2 learned positions
  const wpeInfo = h('div.small.muted', { style: { minHeight: '20px' } }, 'Hover to read values.');
  const wpeCanvas = canvasHeatmap(pos.wpe, { cell: 6, scale: 0.35, onHover: (r, k, v) => { wpeInfo.innerHTML = r == null ? 'Hover to read values.' : `position <b>${r}</b>, dimension <b>${k}</b>: <b>${fmt(v, 3)}</b>`; } });
  wpeCanvas.style.width = '384px';
  const simInfo = h('div.small.muted', { style: { minHeight: '20px' } }, 'Hover to compare two positions.');
  // stretch the colour range between the smallest similarity and 1 so the structure is visible
  const simMin = Math.min(...pos.similarity.flat());
  const simCanvas = canvasHeatmap(pos.similarity.map((r) => r.map((v) => (v - simMin) / (1 - simMin))), { cell: 6, color: seqColor, scale: 1, onHover: (r, k, v) => { simInfo.innerHTML = r == null ? 'Hover to compare two positions.' : `position <b>${r}</b> vs <b>${k}</b>: similarity <b>${fmt(pos.similarity[r][k], 2)}</b>`; } });
  simCanvas.style.width = '384px';

  // ---- 4. RoPE rotating arrows
  const ropeSlider = h('input', { type: 'range', min: 0, max: 40, value: 0 });
  const ropeOut = h('output', '0');
  const ropeBox = h('div.row', { style: { gap: '20px', justifyContent: 'center' } });
  const freqs = [1, 0.3, 0.1, 0.03];
  const paintRope = () => {
    const p = +ropeSlider.value;
    ropeOut.textContent = p;
    ropeBox.replaceChildren(...freqs.map((f, i) => {
      const a = p * f;
      const x = 40 + 30 * Math.cos(a), y = 40 - 30 * Math.sin(a);
      const wrap = document.createElement('div');
      wrap.style.textAlign = 'center';
      wrap.innerHTML = `<svg viewBox="0 0 80 80" width="96" height="96">
        <circle cx="40" cy="40" r="30" fill="none" stroke="var(--border-strong)" stroke-dasharray="3 3"/>
        <line x1="40" y1="40" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--stage-1)" stroke-width="4" stroke-linecap="round"/>
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="var(--stage-1)"/></svg>
        <div class="small muted">pair ${i + 1}: ${['fast', 'medium', 'slow', 'very slow'][i]}</div>`;
      return wrap;
    }));
  };
  ropeSlider.addEventListener('input', paintRope);

  // ---- 5. combine (real GPT-2 numbers for first token of the running example)
  const combine = h('div.stack',
    h('p.small.muted', 'Real GPT-2 numbers: the first 48 dimensions going into layer 1 for the last token of "The cat sat on the".'),
    vectorStrip(cat.resid[0], { cell: 10, height: 24, label: 'token + pos' }),
  );

  root.append(section({
    meta,
    title: 'Word order: positional encoding',
    lede: 'Embeddings say <i>what</i> each token is, but not <i>where</i> it is. Without extra help, the model would read a sentence like a shuffled bag of words.',
    children: [
      explain(
        `<p>Attention (the next stage) compares every token with every other token, and on its own it has <b>no sense of order</b>. So before the tokens enter the network, the model <b>adds a position signal</b> to each embedding, a second list of numbers that encodes "I am word #1", "I am word #2", and so on.</p>
         <p>Once the two lists of numbers are added together, each vector carries both meaning <i>and</i> place.</p>`,
        'Seat numbers at a concert. Everyone (token) has an identity, but the ticket also tells you exactly where they sit, so "who is next to whom" can be worked out.',
      ),
      card({ title: 'Why order matters', sub: 'Same words, opposite meanings. Flip the switch.', badges: [badge('illus')], children: [posToggle, h('div', { style: { height: '12px' } }), orderBox] }),
      card({
        title: 'Recipe 1: sine waves (original Transformer, 2017)',
        sub: 'Each position gets a unique "fingerprint" made of waves at different speeds, a bit like the hands of a clock. Rows = positions, columns = dimensions.',
        badges: [badge('real', 'Computed live with the exact formula from "Attention Is All You Need".')],
        children: [
          h('div.grid-2',
            h('div', sinCanvas, sinInfo),
            h('div.stack',
              h('div.slider-row', h('span.label-sm', 'Position'), posSlider, posOut),
              posStrip,
              h('p.small', html('The left columns change <b>quickly</b> (a seconds hand), the right columns <b>slowly</b> (an hour hand). Together they give every position a unique pattern, and nearby positions get similar patterns.')),
            )),
        ],
      }),
      card({
        title: 'Recipe 2: learned positions (GPT-2)',
        sub: 'GPT-2 didn\'t use a formula. It <b>learned</b> a separate vector for each of its 1,024 positions during training. Left: the first 64 positions × 64 dimensions. Right: how similar each position is to each other position.',
        badges: [badge('real', 'GPT-2\'s actual learned position table (wpe).')],
        children: [h('div.grid-2', h('div', wpeCanvas, wpeInfo), h('div', simCanvas, simInfo)),
          h('p.small', { style: { marginTop: '10px' } }, html('Notice the bright diagonal on the right: GPT-2 taught itself that <b>nearby positions should be similar</b>, which is the same idea as the sine waves, discovered on its own.'))],
      }),
      card({
        title: 'Recipe 3: rotations (RoPE, used by most modern models)',
        sub: 'Llama, Mistral, Qwen and many others rotate pairs of numbers by an angle that depends on position. Drag the slider to move a token along the sentence.',
        badges: [badge('illus', 'Simplified to 4 pairs; real models rotate dozens of pairs per attention head.')],
        children: [h('div.slider-row', h('span.label-sm', 'Position'), ropeSlider, ropeOut), h('div', { style: { height: '10px' } }), ropeBox,
          h('p.small', { style: { marginTop: '10px' } }, html('The clever part: when two tokens are compared, what matters is the <b>difference</b> in their angles, so the model naturally sees <i>relative</i> distance ("3 words apart") instead of absolute seat numbers.'))],
      }),
      card({ title: 'Putting it together', sub: 'Token embedding + position vector = what actually enters the first layer.', badges: [badge('real')], children: [combine] }),
      deeper('Why does context length have a limit?', `
        <p>GPT-2 learned exactly 1,024 position vectors, so it physically cannot handle token #1,025: there is no row for it. Methods like RoPE extend more gracefully, which (along with a lot of engineering) is how modern models reach context windows of hundreds of thousands of tokens. This links back to the token tax: if your language needs 3× the tokens, you fit 3× less text into the same window.</p>`),
      keyIdea('<p><b>Stage 1 complete!</b> Your sentence has become a grid of numbers: one vector per token, each carrying meaning + position. Now the real thinking begins. In Stage 2, these vectors pass through layer after layer of <b>attention</b> and <b>MLPs</b>.</p>'),
    ],
  }));
  paintOrder(); paintSin(); paintRope();
}
