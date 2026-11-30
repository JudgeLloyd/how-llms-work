import { h, html, section, explain, card, badge, keyIdea, deeper, seqColor, seqText, showTok, pct } from '../ui.js';
import { loadJSON } from '../state.js';

// Layers/heads are stored 0-indexed; the UI shows them 1-indexed ("Layer 5 of 12").
const PRESETS = [
  { label: '"it" → "animal"', ex: 'it-tired', L: 4, H: 3, tok: ' it',
    note: 'In layer 5, head 4, the word <b>"it"</b> puts about 85% of its attention on <b>"animal"</b>. This head has learned to link a pronoun to the noun it refers to.' },
  { label: 'tired → animal', ex: 'it-tired', L: 5, H: 10, tok: 'last',
    note: 'At the end of the sentence, "<b>tired</b>" looks back at "<b>animal</b>" (34%) much more than "street" (4%). Animals get tired; streets don\'t.' },
  { label: 'wide → street', ex: 'it-wide', L: 5, H: 10, tok: 'last',
    note: 'Same head, one word changed: now "<b>wide</b>" looks at "<b>street</b>" (14%) more than "animal" (4%). Streets are wide; animals usually aren\'t. The model uses meaning to decide what matters.' },
  { label: 'Previous-token head', ex: 'cat', L: 4, H: 11, tok: 'last',
    note: 'Layer 5, head 12 almost always looks at the <b>token right before</b> it. Simple, but essential: it tells each token what its neighbour is.' },
  { label: 'Induction (copying) head', ex: 'harry', L: 5, H: 1, tok: 'last',
    note: 'The phrase "Mr and Mrs" appears twice. At the second "Mrs", this head (layer 6, head 2) puts 82% of its attention on what came <b>after</b> the first "Mrs" ("D", the start of "Dursley"), so the model can predict it comes again. GPT-2 then predicts " D" with 84% confidence. These <span class="term" data-term="induction-head">induction heads</span> are a key ingredient of in-context learning.' },
  { label: 'Attention sink', ex: 'eiffel', L: 9, H: 9, tok: 'last',
    note: 'Many heads dump most of their attention on the <b>very first token</b>. Researchers call this an "attention sink". When a head has nothing useful to look for, the first token acts like a "no-op" parking spot.' },
];

export async function render(root, meta) {
  const data = await loadJSON('examples');
  const exs = data.examples;
  let ex = exs.find((e) => e.id === 'it-tired');
  let L = 4, H = 3, avg = false;
  let sel = ex.tokens.indexOf(' it');

  const exSelect = h('select.select', exs.map((e) => h('option', { value: e.id }, e.text.length > 50 ? e.text.slice(0, 48) + '…' : e.text)));
  const layer = h('input', { type: 'range', min: 0, max: 11, value: L });
  const head = h('input', { type: 'range', min: 0, max: 11, value: H });
  const layerOut = h('output'), headOut = h('output');
  const avgToggle = h('label.toggle', h('input', { type: 'checkbox', onchange: (e) => { avg = e.target.checked; paint(); } }), 'Average all 12 heads');
  const noteBox = h('div');
  const arcBox = h('div.arc-view');
  const gridBox = h('div', { style: { overflowX: 'auto' } });
  const exNote = h('p.small.muted');
  const predBox = h('div.small');

  exSelect.addEventListener('change', () => { ex = exs.find((e) => e.id === exSelect.value); sel = ex.tokens.length - 1; noteBox.replaceChildren(); paint(); });
  layer.addEventListener('input', () => { L = +layer.value; noteBox.replaceChildren(); paint(); });
  head.addEventListener('input', () => { H = +head.value; noteBox.replaceChildren(); paint(); });

  const matrix = () => {
    if (!avg) return ex.attention[L][H];
    const n = ex.tokens.length;
    return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => ex.attention[L].reduce((s, Hm) => s + Hm[i][j], 0) / 12));
  };

  function paintArcs(A) {
    const n = ex.tokens.length;
    const rowH = 24, W = 520, top = 10;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${n * rowH + top * 2}`);
    svg.setAttribute('class', 'arc-svg');
    const xL = 170, xR = 350;
    let s = '';
    A[sel].forEach((w, j) => {
      if (w < 0.01) return;
      const y1 = top + sel * rowH + rowH / 2, y2 = top + j * rowH + rowH / 2;
      s += `<path d="M${xL} ${y1} C ${xL + 90} ${y1}, ${xR - 90} ${y2}, ${xR} ${y2}" stroke="var(--teal-500)" stroke-width="${1 + w * 14}" opacity="${0.25 + w * 0.75}"/>`;
    });
    ex.tokens.forEach((t, i) => {
      const y = top + i * rowH + rowH / 2 + 5;
      const w = A[sel][i];
      s += `<text x="${xL - 8}" y="${y}" text-anchor="end" class="from${i === sel ? ' on' : ''}" data-i="${i}" fill="${i === sel ? 'var(--text)' : 'var(--text-2)'}">${escape(showTok(t))}</text>`;
      s += `<rect x="${xR + 4}" y="${y - 16}" width="${Math.max(2, w * 150)}" height="20" rx="4" fill="${seqColor(Math.min(0.42, w * 1.3))}" opacity="${i <= sel ? 1 : 0}"/>`;
      s += `<text x="${xR + 10}" y="${y}" fill="${i > sel ? 'var(--border-strong)' : 'var(--text)'}">${escape(showTok(t))}${i <= sel && w >= 0.02 ? `  ${Math.round(w * 100)}%` : ''}</text>`;
    });
    s += `<text x="${xL - 8}" y="${top - 2 + n * rowH + 14}" text-anchor="end" font-size="11" fill="var(--text-3)">FROM (hover)</text>`;
    s += `<text x="${xR + 10}" y="${top - 2 + n * rowH + 14}" font-size="11" fill="var(--text-3)">LOOKS AT</text>`;
    svg.innerHTML = s;
    svg.setAttribute('viewBox', `0 0 ${W} ${n * rowH + top * 2 + 18}`);
    svg.querySelectorAll('text.from').forEach((t) => {
      t.addEventListener('mouseenter', () => { sel = +t.dataset.i; paint(); });
      t.addEventListener('click', () => { sel = +t.dataset.i; paint(); });
    });
    arcBox.replaceChildren(svg);
  }

  function paintGrid(A) {
    const n = ex.tokens.length;
    const cs = n > 14 ? 22 : 30;
    const grid = h('div.attn-grid', { style: { gridTemplateColumns: `90px repeat(${n}, ${cs}px)`, '--cs': `${cs}px` } });
    grid.append(h('span'));
    ex.tokens.forEach((t) => grid.append(h('span.lbl.col', showTok(t))));
    ex.tokens.forEach((t, i) => {
      grid.append(h('span.lbl' + (i === sel ? '.on' : ''), { onclick: () => { sel = i; paint(); } }, showTok(t)));
      A[i].forEach((w, j) => grid.append(h('span.cell' + (j > i ? '.masked' : '') + (i === sel ? '.rowon' : ''), {
        style: { background: seqColor(Math.min(1, w * 1.3)), color: seqText(w * 1.3) },
        'data-tip': j > i ? 'Masked: future token' : `"${showTok(t)}" → "${showTok(ex.tokens[j])}": <b>${pct(w)}</b>`,
        onmouseenter: () => { if (sel !== i) { sel = i; paintArcs(A); markRows(); } },
      })));
    });
    function markRows() {
      grid.querySelectorAll('.cell').forEach((c, k) => c.classList.toggle('rowon', Math.floor(k / n) === sel));
      grid.querySelectorAll('.lbl:not(.col)').forEach((c, k) => c.classList.toggle('on', k === sel));
    }
    gridBox.replaceChildren(grid);
  }

  function paint() {
    exSelect.value = ex.id;
    layer.value = L; head.value = H;
    layerOut.textContent = `${L + 1}`;
    headOut.textContent = avg ? 'all' : `${H + 1}`;
    head.disabled = avg;
    exNote.textContent = ex.note;
    const A = matrix();
    sel = Math.min(sel, ex.tokens.length - 1);
    paintArcs(A);
    paintGrid(A);
    predBox.innerHTML = `Real GPT-2's top predictions for the next token: ${ex.finalTop.slice(0, 5).map((t) => `<code>${escape(showTok(t.token))}</code> ${pct(t.p)}`).join(' · ')}`;
  }

  const presetRow = h('div.chip-row', PRESETS.map((p) => h('button.chip', {
    onclick: (e) => {
      presetRow.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
      e.currentTarget.classList.add('active');
      ex = exs.find((x) => x.id === p.ex);
      L = p.L; H = p.H; avg = false; avgToggle.querySelector('input').checked = false;
      sel = p.tok === 'last' ? ex.tokens.length - 1 : ex.tokens.indexOf(p.tok);
      noteBox.replaceChildren(h('div.key-idea', { style: { '--c': 'var(--stage-2)' } }, h('span.key-icon', '🔍'), h('div', html(p.note))));
      paint();
    },
  }, p.label)));

  root.append(section({
    meta,
    title: 'Attention explorer: inside real GPT-2',
    lede: 'Now for the real thing. These are <b>actual attention weights</b> from GPT-2: 12 layers × 12 heads = 144 attention patterns for every sentence. Some heads have learned surprisingly human-like jobs.',
    children: [
      explain(
        `<p>Pick a sentence, a layer and a head. On the left, <b>hover a word</b> to see where it looks. Line thickness = how much attention. Because of the causal mask, words can only look <b>backwards</b> (upwards in the list).</p>
         <p>Start with the <b>presets</b> below. Each one shows a pattern researchers have documented in GPT-style models.</p>`,
        'An X-ray of the model\'s reading habits. Each head is like a different reader with a different job: one tracks pronouns, one checks the previous word, one looks for repeated phrases.',
      ),
      card({
        title: 'Discoveries to try',
        badges: [badge('real', 'Attention weights exported from GPT-2 small (124M) with the Hugging Face transformers library.')],
        children: [presetRow, h('div', { style: { height: '12px' } }), noteBox],
      }),
      card({
        title: 'Explorer',
        children: [
          h('div.grid-2', { style: { marginBottom: '14px' } },
            h('div.stack', h('div.label-sm', 'Sentence'), exSelect, exNote),
            h('div.stack',
              h('div.slider-row', h('span.label-sm', 'Layer'), layer, layerOut),
              h('div.slider-row', h('span.label-sm', 'Head'), head, headOut),
              avgToggle)),
          h('div.attn-wrap', h('div', { style: { minWidth: '360px' } }, arcBox), h('div', h('div.label-sm', 'Full attention matrix (rows = from, columns = to)'), h('div', { style: { height: '8px' } }), gridBox)),
          h('div', { style: { marginTop: '12px' } }, predBox),
        ],
      }),
      deeper('Why do "it" + "tired" and "it" + "wide" look the same at the word "it"?', `
        <p>Try it: choose either "animal" sentence, layer 5, head 4, and hover <b>"it"</b>. The pattern is <b>identical</b> in both sentences. That\'s the causal mask at work: when GPT-2 is at "it", it <i>cannot see</i> "tired" or "wide" yet; they come later! So it makes its best guess ("animal", the main character).</p>
        <p>The disambiguation happens <b>later</b>, at the words "tired"/"wide", which <i>can</i> look back at both nouns (see the "tired → animal" and "wide → street" presets). Famous diagrams of this example often come from BERT-style models that read in both directions. GPT reads strictly left to right.</p>`),
      deeper('A word of caution about reading attention', `
        <p>Attention patterns are a fascinating window, but researchers warn they aren\'t the full explanation. A head might attend to a token without the information mattering much, and the MLP layers do a lot of the work too. Interpretability research (e.g. by Anthropic and others) combines attention maps with other tools to really understand what models do.</p>`),
      keyIdea('<p>Nobody programmed "resolve pronouns" or "copy repeated phrases". These behaviours <b>emerged from training</b> on next-word prediction, because they help predict text. That\'s one of the most remarkable things about LLMs.</p>'),
    ],
  }));
  paint();
}

function escape(s) { return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
