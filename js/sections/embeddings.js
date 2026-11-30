import { h, html, section, explain, card, badge, keyIdea, deeper, vectorStrip, barList } from '../ui.js';
import { loadJSON } from '../state.js';
import { quiz } from '../quiz.js';

const CAT_COLORS = {
  'animals': '#e07a3f', 'royalty & people': '#7b5fd3', 'countries': '#1f4fb5', 'cities': '#2b9bd6',
  'numbers': '#8a8f9c', 'colors': '#d6457a', 'food': '#c9a227', 'verbs': '#22895f', 'feelings': '#2a93a8',
};

export async function render(root, meta) {
  const data = await loadJSON('embeddings');
  const pts = data.points;
  const W = 680, H = 470, P = 28;
  const X = (x) => P + x * (W - 2 * P);
  const Y = (y) => P + (1 - y) * (H - 2 * P);
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };

  let selected = pts.find((p) => p.w === 'cat') || pts[0];
  const hidden = new Set();

  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'emb-svg', role: 'img', 'aria-label': 'Map of word embeddings' });
  const bg = svgEl('rect', { x: -2000, y: -2000, width: 5000, height: 5000, fill: 'transparent', style: 'cursor:zoom-in' });
  const linesG = svgEl('g');
  const ptsG = svgEl('g');
  svg.append(bg, linesG, ptsG);

  // Zoom: click empty space to zoom in there; labels stay the same size, so crowded clusters spread out.
  let zoom = 1;
  const zoomBtn = h('button.btn.sm', { onclick: () => setZoom(1, W / 2, H / 2) }, '⤢ Reset zoom');
  function setZoom(z, cx, cy) {
    zoom = z;
    const vw = W / z, vh = H / z;
    const x0 = Math.max(0, Math.min(W - vw, cx - vw / 2)), y0 = Math.max(0, Math.min(H - vh, cy - vh / 2));
    svg.setAttribute('viewBox', `${x0} ${y0} ${vw} ${vh}`);
    groups.forEach(({ c, t }) => { c.setAttribute('r', 6 / z); t.setAttribute('font-size', 11 / z); t.setAttribute('dx', (2 / z)); });
    linesG.querySelectorAll('line').forEach((l) => l.setAttribute('stroke-width', 1 / z));
    zoomBtn.disabled = z === 1;
    bg.style.cursor = z >= 4 ? 'zoom-out' : 'zoom-in';
  }
  bg.addEventListener('click', (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    setZoom(zoom >= 4 ? 1 : zoom * 2, p.x, p.y);
  });

  const groups = pts.map((p) => {
    const g = svgEl('g', { class: 'pt-g' });
    const c = svgEl('circle', { cx: X(p.x), cy: Y(p.y), r: 6, fill: CAT_COLORS[p.cat], class: 'pt' });
    const t = svgEl('text', { x: X(p.x) + 6, y: Y(p.y), dy: '0.35em', fill: 'var(--text)', 'font-size': 11 });
    t.textContent = p.w;
    g.append(c, t);
    g.addEventListener('click', () => { selected = p; paint(); });
    g.addEventListener('mouseenter', () => c.setAttribute('r', 9 / zoom));
    g.addEventListener('mouseleave', () => c.setAttribute('r', 6 / zoom));
    ptsG.append(g);
    return { g, c, t };
  }).map((o) => Object.assign(o.g, { c: o.c, t: o.t }));

  const legend = h('div.legend', data.categories.map((c) => h('span', {
    onclick: (e) => { hidden.has(c) ? hidden.delete(c) : hidden.add(c); e.currentTarget.classList.toggle('off'); paint(); },
  }, h('i', { style: { background: CAT_COLORS[c] } }), c)));

  const side = h('div.stack');

  function paint() {
    const nbNames = new Set(selected.nb.map(([n]) => n.toLowerCase()));
    pts.forEach((p, i) => {
      const g = groups[i];
      g.style.display = hidden.has(p.cat) ? 'none' : '';
      g.classList.toggle('sel', p === selected);
    });
    linesG.replaceChildren();
    for (const p of pts) {
      if (p !== selected && nbNames.has(p.w.toLowerCase()) && !hidden.has(p.cat)) {
        linesG.append(svgEl('line', { x1: X(selected.x), y1: Y(selected.y), x2: X(p.x), y2: Y(p.y), class: 'nb-line', 'stroke-width': 1 / zoom }));
      }
    }
    side.replaceChildren(
      h('div', h('div.label-sm', 'Selected word'), h('h2', { style: { margin: '4px 0 0', color: CAT_COLORS[selected.cat] } }, selected.w),
        h('div.small.muted', `token ID ${selected.id} · category: ${selected.cat}`)),
      h('div', h('div.label-sm', 'First 32 of its 768 numbers'), h('div', { style: { height: '6px' } }),
        vectorStrip(selected.vec, { cell: 8, height: 26, scale: 0.25 })),
      h('div', h('div.label-sm', 'Closest tokens in all of GPT-2\'s vocabulary'), h('div', { style: { height: '6px' } }),
        barList(selected.nb.map(([n, s]) => ({ label: n, value: s, note: s.toFixed(2) })), { max: 1, labelWidth: 90, color: CAT_COLORS[selected.cat] }),
        h('div.small.muted', { style: { marginTop: '4px' } }, 'Score = cosine similarity (1.0 = pointing the same way).')),
    );
  }

  // ---- analogies
  const anaBox = h('div');
  let anaIdx = 0;
  function paintAnalogy() {
    const a = data.analogies[anaIdx];
    anaBox.replaceChildren(
      h('div.analogy-eq',
        h('span.w', a.a), h('span.op', '−'), h('span.w', a.b), h('span.op', '+'), h('span.w', a.c), h('span.op', '≈'), h('span.w.ans', a.results[0][0])),
      h('div', { style: { marginTop: '14px' } }, h('div.label-sm', 'Top results (nearest tokens to the computed vector, excluding the three input words)'), h('div', { style: { height: '6px' } }),
        barList(a.results.map(([n, s], i) => ({ label: n, value: s, note: s.toFixed(2), highlight: i === 0 })), { max: 1, labelWidth: 100, color: 'var(--green-500)' })),
    );
  }
  const anaChips = h('div.chip-row', data.analogies.map((a, i) => h('button.chip' + (i === 0 ? '.active' : ''), {
    onclick: (e) => { anaIdx = i; anaChips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active')); e.currentTarget.classList.add('active'); paintAnalogy(); },
  }, `${a.a} − ${a.b} + ${a.c}`)));

  root.append(section({
    meta,
    title: 'Embeddings: meaning as numbers',
    lede: 'Each token ID is swapped for a long list of numbers called an <b>embedding</b>. These numbers are where meaning starts to live, and words with similar meanings end up close together.',
    children: [
      explain(
        `<p>The model has a giant lookup table with one row per token. For GPT-2 that\'s <b>50,257 rows × 768 columns</b>. Token ID 3797 (" cat") simply picks out row 3797: a list of 768 numbers, called its <span class="term" data-term="embedding">embedding</span>.</p>
         <p>Nobody chose these numbers. They started random, and training nudged them billions of times until tokens used in similar ways ended up with similar numbers. The result: you can think of each token as a <b>point in a 768-dimensional space</b>, where distance means difference in meaning.</p>`,
        'GPS coordinates for meaning. Instead of 2 numbers (latitude, longitude) placing you on a map, each word gets 768 numbers placing it in "meaning space". Cats live near dogs, Paris lives near Berlin.',
      ),
      card({
        title: 'The embedding map',
        sub: `Real GPT-2 embeddings for ${pts.length} words, squashed from 768 dimensions down to 2 so we can see them. <b>Click any word</b> to see its nearest neighbours. <b>Click empty space</b> to zoom into a crowded cluster. Click the legend to hide categories.`,
        badges: [badge('real', 'Exported from GPT-2\'s actual embedding table (wte). Flattened to 2-D with t-SNE, which keeps each word next to its closest neighbours but distorts long distances. The axes have no meaning, and the neighbour list (computed in the full 768 dimensions) is the more exact measurement.')],
        children: [h('div.row.between', legend, zoomBtn), h('div', { style: { height: '10px' } }), h('div.emb-wrap', svg, side)],
      }),
      card({
        title: 'Word arithmetic',
        sub: 'Because meanings are numbers, you can do math with them. Take the vector for "king", subtract "man", add "woman"… and look at what\'s nearest.',
        badges: [badge('real', 'Computed with GPT-2\'s real embedding vectors; the nearest token was searched across the full vocabulary.')],
        children: [anaChips, h('div', { style: { height: '16px' } }), anaBox],
      }),
      deeper('How "close" is measured, and an important caveat', `
        <p>Closeness is measured with <span class="term" data-term="cosine">cosine similarity</span>: do the two 768-number arrows point in the same direction? 1.0 means the same direction, 0 means unrelated.</p>
        <div class="formula">cos(a, b) = (a · b) / (|a| × |b|)</div>
        <p><b>Caveat:</b> these are the model\'s <i>starting</i> embeddings, before any context. The token " bank" gets the same vector whether you mean a river bank or a money bank. Telling them apart is the job of the next stages, especially <b>attention</b>, which mixes in information from surrounding words.</p>
        <p><b>Multilingual models</b> trained on many languages learn embeddings where "cat", "gato", "chat" and "猫" land close together. Concepts become partly language-independent, which is one reason why an LLM can translate. (GPT-2 was trained mostly on English, so it can\'t show this well.)</p>`),
      quiz({
        q: 'In GPT-2, where do the numbers in an embedding come from?',
        options: [
          ['Linguists wrote them by hand for each word', false, 'With 50,257 tokens × 768 numbers, that would be 38 million hand-picked values!'],
          ['They start random and are adjusted during training until similar words get similar vectors', true, 'Right. The meanings emerge from patterns in how words are used together.'],
          ['They are the token\'s ID number repeated 768 times', false, 'No. The ID only says which row of the table to look up.'],
        ],
      }),
      keyIdea('<p>An embedding turns a meaningless ID into a point in "meaning space". But there\'s a problem: so far, nothing tells the model <b>where</b> in the sentence each word was. "Dog bites man" and "man bites dog" would look identical. Next: position.</p>'),
    ],
  }));
  paint();
  paintAnalogy();
}
