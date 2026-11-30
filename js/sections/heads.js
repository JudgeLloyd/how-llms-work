import { h, html, section, explain, card, badge, keyIdea, deeper, seqColor, seqText, showTok, pct, barList } from '../ui.js';
import { loadJSON } from '../state.js';

// Score each head on simple, well-known patterns (computed from the real attention weights).
function headScores(ex, L, H) {
  const A = ex.attention[L][H];
  const n = A.length;
  let prev = 0, first = 0, self = 0;
  for (let i = 1; i < n; i++) { prev += A[i][i - 1]; first += A[i][0]; self += A[i][i]; }
  prev /= n - 1; first /= n - 1; self /= n - 1;
  // induction: attend to the token right AFTER an earlier copy of the current token
  let ind = 0, c = 0;
  for (let i = 1; i < n; i++) for (let k = 1; k < i; k++) {
    if (ex.tokens[k - 1] === ex.tokens[i] && k - 1 < i) { ind += A[i][k]; c++; }
  }
  ind = c ? ind / c : 0;
  return { prev, first, self, ind };
}

const PATTERNS = [
  { key: 'prev', name: 'Previous token', color: '#2b6fd6', desc: 'Looks at the word just before. Builds two-word context like "New → York".' },
  { key: 'first', name: 'Attention sink', color: '#7b8aa3', desc: 'Parks attention on the first token when nothing else is relevant.' },
  { key: 'self', name: 'Self', color: '#d48a1c', desc: 'Mostly looks at itself, keeping its own information.' },
  { key: 'ind', name: 'Induction', color: '#22895f', desc: 'Finds an earlier copy of the current token and looks at what came next, to continue repeated patterns.' },
];
const THRESH = { prev: 0.6, first: 0.75, self: 0.5, ind: 0.4 };

// Priority order: specific, rarer behaviours first; "attention sink" is the fallback.
const PRIORITY = ['ind', 'prev', 'self', 'first'];
function classify(s, hasRepeats) {
  for (const key of PRIORITY) {
    if (key === 'ind' && !hasRepeats) continue;
    if (s[key] >= THRESH[key]) return PATTERNS.find((p) => p.key === key);
  }
  return null;
}

function miniCanvas(A, size = 96) {
  const n = A.length;
  const c = document.createElement('canvas');
  c.width = n; c.height = n;
  const ctx = c.getContext('2d');
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    ctx.fillStyle = j > i ? '#eef1f6' : seqColor(Math.min(1, A[i][j] * 1.3));
    ctx.fillRect(j, i, 1, 1);
  }
  c.style.width = '100%';
  c.style.aspectRatio = '1';
  void size;
  return c;
}

export async function render(root, meta) {
  const data = await loadJSON('examples');
  const exs = data.examples;
  let ex = exs.find((e) => e.id === 'harry');
  let L = 5;
  let bigH = 1;

  const exSelect = h('select.select', exs.map((e) => h('option', { value: e.id }, e.text.length > 50 ? e.text.slice(0, 48) + '…' : e.text)));
  const layer = h('input', { type: 'range', min: 0, max: 11, value: L });
  const layerOut = h('output');
  const tiles = h('div.heads-grid');
  const big = h('div');
  const census = h('div');

  exSelect.addEventListener('change', () => { ex = exs.find((e) => e.id === exSelect.value); paint(); });
  layer.addEventListener('input', () => { L = +layer.value; paint(); });

  const hasRepeats = () => new Set(ex.tokens).size < ex.tokens.length;

  function paintBig() {
    const A = ex.attention[L][bigH];
    const n = A.length;
    const cs = n > 14 ? 22 : 30;
    const s = headScores(ex, L, bigH);
    const grid = h('div.attn-grid', { style: { gridTemplateColumns: `90px repeat(${n}, ${cs}px)`, '--cs': `${cs}px` } });
    grid.append(h('span'));
    ex.tokens.forEach((t) => grid.append(h('span.lbl.col', showTok(t))));
    ex.tokens.forEach((t, i) => {
      grid.append(h('span.lbl', showTok(t)));
      A[i].forEach((w, j) => grid.append(h('span.cell' + (j > i ? '.masked' : ''), {
        style: { background: seqColor(Math.min(1, w * 1.3)), color: seqText(w * 1.3) },
        'data-tip': j > i ? 'masked' : `"${showTok(t)}" → "${showTok(ex.tokens[j])}": <b>${pct(w)}</b>`,
      })));
    });
    big.replaceChildren(h('div.grid-2',
      h('div', { style: { overflowX: 'auto' } }, h('div.label-sm', `Layer ${L + 1}, head ${bigH + 1}`), h('div', { style: { height: '8px' } }), grid),
      h('div', h('div.label-sm', 'Pattern scores for this head'), h('div', { style: { height: '8px' } }),
        barList(PATTERNS.filter((p) => p.key !== 'ind' || hasRepeats()).map((p) => ({ label: p.name, value: s[p.key], color: p.color })), { max: 1, labelWidth: 120, mono: false }),
        h('p.small.muted', { style: { marginTop: '8px' } }, 'Average attention given to: the previous token, the first token, itself, and (if the text repeats) the token after an earlier copy.'))));
  }

  function paint() {
    exSelect.value = ex.id;
    layer.value = L;
    layerOut.textContent = L + 1;
    tiles.replaceChildren(...Array.from({ length: 12 }, (_, H) => {
      const s = headScores(ex, L, H);
      const p = classify(s, hasRepeats());
      return h('button.head-tile' + (H === bigH ? '.active' : ''), { type: 'button', onclick: () => { bigH = H; paint(); }, style: p ? { '--c': p.color } : {} },
        h('span.tag', p ? p.name : ''),
        miniCanvas(ex.attention[L][H]),
        h('small', `head ${H + 1}`));
    }));
    paintBig();

    // census across all 144 heads for this example
    const counts = Object.fromEntries(PATTERNS.map((p) => [p.key, 0]));
    let other = 0;
    for (let l = 0; l < 12; l++) for (let hh = 0; hh < 12; hh++) {
      const p = classify(headScores(ex, l, hh), hasRepeats());
      if (p) counts[p.key]++; else other++;
    }
    census.replaceChildren(barList([
      ...PATTERNS.filter((p) => p.key !== 'ind' || hasRepeats()).map((p) => ({ label: p.name, value: counts[p.key], color: p.color, note: `${counts[p.key]} heads` })),
      { label: 'Mixed / other', value: other, color: 'var(--border-strong)', note: `${other} heads` },
    ], { max: 144, labelWidth: 130, mono: false }));
  }

  root.append(section({
    meta,
    title: 'Multi-head attention',
    lede: 'One attention pattern isn\'t enough. Each layer runs <b>12 attention heads in parallel</b>, each with its own Query/Key/Value weights, so each can look for something different.',
    children: [
      explain(
        `<p>A single head can only produce one set of attention weights per token. But language has many relationships at once: grammar, meaning, position, repetition. So the model splits the work across several <span class="term" data-term="head">heads</span>.</p>
         <p>In GPT-2, each layer has 12 heads that each work with 64-number vectors (12 × 64 = 768). Their outputs are joined back together and mixed by one more weight matrix.</p>`,
        'A detective team. Instead of one detective reading every clue, twelve specialists work in parallel: one tracks names, one checks timelines, one looks for repeated patterns. Then they combine their reports.',
      ),
      card({
        title: 'All 12 heads of one layer',
        sub: 'Each tile is a full attention matrix (rows look at columns). Tiles are tagged automatically when they match a known pattern. Click a tile to enlarge it.',
        badges: [badge('real', 'Real GPT-2 attention. The pattern tags come from simple scores computed from those weights.')],
        children: [
          h('div.grid-2', { style: { marginBottom: '14px' } },
            h('div.stack', h('div.label-sm', 'Sentence'), exSelect),
            h('div.stack', h('div.label-sm', 'Layer'), h('div.slider-row', h('span', '1'), layer, layerOut))),
          tiles,
        ],
      }),
      card({ title: 'Zoom in', children: [big] }),
      card({
        title: 'Head "personalities" found across all 144 heads',
        sub: 'How many of GPT-2\'s 144 heads (12 layers × 12) show each pattern on the selected sentence. Try the repeated "Mr and Mrs" sentence to see induction heads.',
        badges: [badge('real')],
        children: [h('div.pattern-cards', { style: { marginBottom: '16px' } }, PATTERNS.map((p) => h('div.pattern-card', { style: { '--c': p.color } }, h('b', { style: { color: p.color } }, p.name), h('p', p.desc)))), census],
      }),
      deeper('How the heads\' results get combined', `
        <div class="formula">MultiHead(X) = Concat(head₁, …, head₁₂) · W<sub>O</sub></div>
        <p>Each head outputs a 64-number vector per token. The 12 outputs are placed side by side (64 × 12 = 768 numbers) and multiplied by an output matrix W<sub>O</sub>, which blends what all heads found before it is added into the residual stream.</p>
        <p>Researchers found that some heads can be removed with almost no effect, while others (like induction heads) are crucial. The pattern tags here are simple heuristics; real head behaviour is often more subtle and context-dependent.</p>`),
      keyIdea('<p>Attention <b>gathers</b> information from other tokens. But gathering isn\'t thinking. Each token still needs to <b>process</b> what it collected. That\'s the job of the second half of every block: the MLP.</p>'),
    ],
  }));
  paint();
}
