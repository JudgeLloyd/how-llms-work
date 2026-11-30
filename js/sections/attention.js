import { h, html, section, explain, card, badge, keyIdea, deeper, stepper, barList, dot, softmax, fmt, pct, seqColor, seqText, showTok, tokenColor, divColor } from '../ui.js';
import { quiz } from '../quiz.js';

// Hand-designed 4-dimensional toy vectors for "The cat sat on the".
// Real models learn Q/K/V weight matrices; these are chosen so the patterns are easy to read.
const TOKENS = ['The', ' cat', ' sat', ' on', ' the'];
const Q = [
  [0.4, 0.0, 1.0, 0.0],
  [0.6, 0.2, 2.0, 0.3],
  [2.4, 0.2, 0.0, 0.3],
  [0.2, 2.2, 0.0, 0.2],
  [1.0, 0.9, 0.4, 1.2],
];
const K = [
  [0.1, 0.0, 1.0, 0.0],
  [1.2, 0.1, 0.0, 0.2],
  [0.1, 1.2, 0.0, 0.4],
  [0.0, 0.3, 0.8, 0.8],
  [0.2, 0.0, 0.9, 1.0],
];
const V = [
  [0.0, 0.0, 0.0, 1.0],
  [1.0, 0.0, 0.0, 0.2],
  [0.0, 1.0, 0.3, 0.0],
  [0.0, 0.2, 1.0, 0.0],
  [0.0, 0.0, 0.1, 1.0],
];
const V_FEATURES = ['animal?', 'action?', 'place?', 'specific?'];
const D = 4;

function vecInline(v, kind) {
  const col = { q: '#1f4fb5', k: '#1d7690', v: '#22895f' }[kind];
  return h('span.vec-inline', v.map((x) => h('span', { style: { background: `color-mix(in srgb, ${col} ${Math.min(Math.abs(x) / 2.4, 1) * 55}%, white)` } }, fmt(x, 1))));
}

export function render(root, meta) {
  let focus = 2;          // " sat"
  let masked = true;
  let stepIdx = 0;

  const pick = h('div.pick-row');
  const paintPick = () => {
    pick.replaceChildren(h('span.label-sm', 'Focus token:'), ...TOKENS.map((t, i) => h('button.tok' + (i === focus ? '.sel' : ''), {
      type: 'button', style: { background: tokenColor(i), border: 0 }, onclick: () => { focus = i; paintPick(); st.go(stepIdx); paintMatrix(); },
    }, showTok(t))), h('span.spacer'),
    h('label.toggle', h('input', { type: 'checkbox', checked: masked, onchange: (e) => { masked = e.target.checked; st.go(stepIdx); paintMatrix(); } }), 'Causal mask (GPT-style)'));
  };

  const raw = () => TOKENS.map((_, j) => dot(Q[focus], K[j]));
  const scaled = () => raw().map((s) => s / Math.sqrt(D));
  const withMask = () => scaled().map((s, j) => (masked && j > focus ? -Infinity : s));
  const weights = () => softmax(withMask());
  const output = () => { const w = weights(); return [0, 1, 2, 3].map((d) => w.reduce((s, wj, j) => s + wj * V[j][d], 0)); };
  const ft = () => `"${showTok(TOKENS[focus])}"`;

  const steps = [
    { title: 'Three roles', render: (el) => el.append(
      h('p', html(`Every token creates three vectors by multiplying its embedding by three learned weight matrices:`)),
      h('div.grid-3', { style: { marginBottom: '14px' } },
        h('div.stat', { style: { '--c': '#1f4fb5' } }, h('b', 'Query'), h('span', '"What am I looking for?"')),
        h('div.stat', { style: { '--c': '#1d7690' } }, h('b', 'Key'), h('span', '"What do I have to offer?"')),
        h('div.stat', { style: { '--c': '#22895f' } }, h('b', 'Value'), h('span', '"Here\'s my actual information."'))),
      h('div.qkv-grid',
        h('span'), h('span.hd.q', 'Query (Q)'), h('span.hd.k', 'Key (K)'), h('span.hd.v', 'Value (V)'),
        ...TOKENS.flatMap((t, i) => [h('b', { style: { fontWeight: i === focus ? 800 : 500 } }, `"${showTok(t)}"`), vecInline(Q[i], 'q'), vecInline(K[i], 'k'), vecInline(V[i], 'v')])),
      h('p.small.muted', { style: { marginTop: '12px' } }, html(`Here the vectors have just 4 numbers so we can read them; GPT-2 uses 64 per head. In this toy, the Value numbers roughly mean: ${V_FEATURES.map((f) => `<i>${f}</i>`).join(', ')}.`)),
    ) },
    { title: 'Compare (dot product)', render: (el) => {
      const r = raw();
      el.append(
        h('p', html(`To decide where ${ft()} should look, its <b>Query</b> is compared to every token\'s <b>Key</b> with a dot product: multiply matching numbers, then add them up. A big result means "you have what I\'m looking for."`)),
        ...TOKENS.map((t, j) => h('div.math-row' + (masked && j > focus ? '.masked' : ''),
          h('span.who', `"${showTok(t)}"`),
          h('span', Q[focus].map((q, d) => `${fmt(q, 1)}×${fmt(K[j][d], 1)}`).join(' + ')),
          h('span.res', '= ', fmt(r[j], 2)))),
      );
    } },
    { title: 'Scale', render: (el) => {
      const r = raw(), s = scaled();
      el.append(
        h('p', html(`The scores are divided by <b>√${D} = ${Math.sqrt(D)}</b> (the square root of the vector size). With GPT-2's 64-number vectors it would be √64 = 8. This keeps scores from getting so large that the next step becomes all-or-nothing.`)),
        ...TOKENS.map((t, j) => h('div.math-row' + (masked && j > focus ? '.masked' : ''),
          h('span.who', `"${showTok(t)}"`), h('span', `${fmt(r[j], 2)} ÷ ${Math.sqrt(D)}`), h('span.res', '= ', fmt(s[j], 2)))),
      );
    } },
    { title: 'Mask the future', render: (el) => {
      const m = withMask();
      el.append(
        h('p', html(masked
          ? `GPT-style models write left to right, so a token may only look at itself and <b>earlier</b> tokens. Any token after ${ft()} gets a score of <b>−∞</b>, which becomes exactly 0% in the next step. This is the <span class="term" data-term="causal-mask">causal mask</span>.`
          : `<b>Mask is off.</b> Every token can see every other token, including future ones. Models like BERT (used for search and classification) work this way. Switch the mask back on to see GPT behaviour.`)),
        ...TOKENS.map((t, j) => h('div.math-row' + (m[j] === -Infinity ? '.masked' : ''),
          h('span.who', `"${showTok(t)}"`), h('span', m[j] === -Infinity ? '🔒 comes later, so it\'s hidden' : '✓ visible'), h('span.res', fmt(m[j], 2)))),
        focus === 0 && masked ? h('p.small.muted', 'The first token can only look at itself!') : null,
      );
    } },
    { title: 'Softmax → percentages', render: (el) => {
      const w = weights();
      el.append(
        h('p', html(`<span class="term" data-term="softmax">Softmax</span> turns the scores into percentages that add up to 100%: e<sup>score</sup> for each, divided by the total. These are the <b>attention weights</b>: how much ${ft()} pays attention to each token.`)),
        barList(TOKENS.map((t, j) => ({ label: `"${showTok(t)}"`, value: w[j], highlight: w[j] === Math.max(...w) })), { max: 1, labelWidth: 80 }),
        h('p.small', { style: { marginTop: '12px' } }, html(focus === 2 ? 'In this toy, <b>"sat"</b> looks mostly at <b>"cat"</b>: the verb is finding its subject (who sat?).' : focus === 3 ? '<b>"on"</b> looks mostly at <b>"sat"</b>: the preposition finds the action it belongs to.' : focus === 1 ? '<b>"cat"</b> looks at <b>"The"</b>: which cat? "The" cat.' : '')),
      );
    } },
    { title: 'Blend the values', render: (el) => {
      const w = weights(), o = output();
      el.append(
        h('p', html(`Finally, ${ft()} collects a <b>weighted mix of everyone\'s Values</b>: ${Math.round(Math.max(...w) * 100)}% of the most-attended token\'s information, smaller amounts of the rest. The result is added to ${ft()}\'s vector, so it now "knows" about its context.`)),
        ...TOKENS.map((t, j) => h('div.math-row' + (w[j] < 0.005 ? '.masked' : ''),
          h('span.who', `"${showTok(t)}"`), h('span', `${pct(w[j], 0)} × `), vecInline(V[j], 'v'))),
        h('div.math-row', h('span.who', '= output'), h('span'), vecInline(o, 'v'), h('span.res.small', V_FEATURES.map((f, d) => `${f} ${fmt(o[d], 2)}`).join(' · '))),
      );
    } },
  ];

  const st = stepper(steps, { onChange: (i) => { stepIdx = i; } });

  // full matrix
  const matrixBox = h('div');
  function paintMatrix() {
    const grid = h('div.attn-grid', { style: { gridTemplateColumns: `70px repeat(${TOKENS.length}, 46px)`, '--cs': '46px' } });
    grid.append(h('span'));
    TOKENS.forEach((t) => grid.append(h('span.lbl.col', showTok(t))));
    TOKENS.forEach((t, i) => {
      const s = TOKENS.map((_, j) => (masked && j > i ? -Infinity : dot(Q[i], K[j]) / Math.sqrt(D)));
      const w = softmax(s);
      grid.append(h('span.lbl' + (i === focus ? '.on' : ''), { onclick: () => { focus = i; paintPick(); st.go(stepIdx); paintMatrix(); } }, showTok(t)));
      w.forEach((x, j) => grid.append(h('span.cell' + (s[j] === -Infinity ? '.masked' : '') + (i === focus ? '.rowon' : ''), {
        style: { background: seqColor(x), color: seqText(x) }, 'data-tip': `"${showTok(t)}" → "${showTok(TOKENS[j])}": <b>${pct(x)}</b>`,
      }, s[j] === -Infinity ? '' : Math.round(x * 100))));
    });
    matrixBox.replaceChildren(grid);
  }

  root.append(section({
    meta,
    title: 'Self-attention, step by step',
    lede: 'Attention is how tokens share information. It\'s the core idea of the Transformer. We\'ll walk through the exact math on a tiny example, one step at a time.',
    children: [
      explain(
        `<p>Consider "The cat sat on the…". To understand "sat", the model needs to know <i>who</i> sat. <span class="term" data-term="attention">Attention</span> lets the "sat" token search the earlier tokens, find "cat", and copy useful information from it.</p>
         <p>It works like a search engine inside the model: each token issues a <span class="term" data-term="query">query</span>, every token advertises a <span class="term" data-term="key">key</span>, and matching pairs exchange <span class="term" data-term="value">values</span>.</p>`,
        'A classroom where each student (token) holds up a question card (Query) and wears a name tag describing what they know (Key). Each student listens most to classmates whose name tags match their question, and takes notes from them (Values).',
      ),
      card({
        title: 'Attention calculator',
        sub: 'Choose a token to focus on, then step through. All the math is computed live.',
        badges: [badge('real', 'The math (dot product → scale → mask → softmax → weighted sum) is exactly what GPT models do.'), badge('illus', 'The vectors are hand-designed 4-number toys so the pattern is readable; real ones have 64 numbers per head and are learned.')],
        children: [pick, h('div', { style: { height: '16px' } }), st],
      }),
      card({
        title: 'All tokens at once: the attention matrix',
        sub: 'Each row shows where one token looks (numbers are %). Every token does this simultaneously. Click a row label to focus it above. Toggle the causal mask to see the triangle appear.',
        badges: [badge('illus')],
        children: [matrixBox],
      }),
      deeper('The full formula', `
        <p>Written compactly, for all tokens at once (as matrices), this is the famous equation from the 2017 paper:</p>
        <div class="formula">Attention(Q, K, V) = softmax( Q·Kᵀ / √d<sub>k</sub> + mask ) · V</div>
        <p>where Q = X·W<sub>Q</sub>, K = X·W<sub>K</sub>, V = X·W<sub>V</sub>, X is the matrix of token vectors, and W<sub>Q</sub>, W<sub>K</sub>, W<sub>V</sub> are learned weight matrices. Finally the result is multiplied by one more matrix W<sub>O</sub> and added into the residual stream. Because every token compares with every other token, the cost grows with the <b>square</b> of the text length, which is why very long contexts are expensive.</p>`),
      quiz({
        q: 'In a GPT-style model, which tokens can "sat" pay attention to in "The cat sat on the"?',
        options: [
          ['All five tokens', false, 'That\'s true for BERT-style models, but GPT uses a causal mask that hides future tokens.'],
          ['"The", "cat", and "sat" itself', true, 'Right. Only itself and earlier tokens. "on" and "the" come later, so they\'re masked.'],
          ['Only "cat"', false, 'It may focus mostly on "cat", but it can attend to any earlier token (and itself).'],
        ],
      }),
      keyIdea('<p>Attention = <b>compare</b> (Query·Key), <b>normalise</b> (softmax), <b>collect</b> (weighted Values). That\'s it! Next, let\'s look at what <b>real</b> attention patterns look like inside GPT-2.</p>'),
    ],
  }));
  paintPick();
  paintMatrix();
}
