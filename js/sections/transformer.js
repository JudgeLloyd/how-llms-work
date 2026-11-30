import { h, html, section, explain, card, badge, keyIdea, deeper } from '../ui.js';
import { loadJSON } from '../state.js';

const PARTS = [
  { id: 'embed', label: 'Token embeddings + positions', y: 560, color: '#e3edfb', stroke: '#2b6fd6', link: 'embeddings',
    text: 'Where Stage 1 left off: one 768-number vector per token, carrying meaning + position. This becomes the start of the <b>residual stream</b>.' },
  { id: 'ln1', label: 'LayerNorm', y: 470, color: '#f1f4f8', stroke: '#7b8aa3', small: true, link: 'residual',
    text: 'Rescales each vector to a standard size so numbers stay stable through many layers.' },
  { id: 'attn', label: 'Multi-head self-attention', y: 410, color: '#e0f3f6', stroke: '#2a93a8', link: 'attention',
    text: '<b>Tokens talk to each other.</b> Each token looks back at earlier tokens and pulls in information from the relevant ones. This is the only place where information moves <i>between</i> positions.' },
  { id: 'add1', label: '+ add back', y: 352, color: '#fff', stroke: '#c5cfdd', small: true, link: 'residual',
    text: 'The attention output is <b>added</b> to the original vector instead of replacing it. This "residual connection" lets information flow straight through and makes deep networks trainable.' },
  { id: 'ln2', label: 'LayerNorm', y: 300, color: '#f1f4f8', stroke: '#7b8aa3', small: true, link: 'residual',
    text: 'Normalise again before the next sub-layer.' },
  { id: 'mlp', label: 'Feed-forward network (MLP)', y: 240, color: '#e2f6ec', stroke: '#3dbe8b', link: 'mlp',
    text: '<b>Each token thinks on its own.</b> A small two-layer neural network processes every token\'s vector separately. Much of the model\'s stored knowledge ("Paris is in France") seems to live here.' },
  { id: 'add2', label: '+ add back', y: 182, color: '#fff', stroke: '#c5cfdd', small: true, link: 'residual',
    text: 'Again the result is added back into the residual stream.' },
  { id: 'repeat', label: '↻ repeat × 12 layers', y: 120, color: '#ecebfb', stroke: '#6b5fd3', link: 'logit-lens',
    text: 'The whole block (attention + MLP) is repeated with different learned weights each time. GPT-2 small has 12 blocks; GPT-3 has 96.' },
  { id: 'out', label: 'Final vector → next-token scores', y: 40, color: '#e2f6ec', stroke: '#22895f', link: 'logits',
    text: 'After the last block, the vector of the last token is compared to every vocabulary token to score what comes next (Stage 3).' },
];

const MODELS = [
  ['GPT-2 small (2019)', '124M', 12, 768, 12, '1,024', true],
  ['GPT-2 XL (2019)', '1.5B', 48, '1,600', 25, '1,024'],
  ['GPT-3 (2020)', '175B', 96, '12,288', 96, '2,048'],
  ['Llama 3 8B (2024)', '8B', 32, '4,096', 32, '8,192'],
  ['Llama 3.1 70B (2024)', '70B', 80, '8,192', 64, '128K'],
  ['Llama 3.1 405B (2024)', '405B', 126, '16,384', 128, '128K'],
];

export async function render(root, meta) {
  const info = await loadJSON('model_info');
  const NS = 'http://www.w3.org/2000/svg';
  const W = 340, H = 620;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'tf-diagram');

  let inner = `
    <defs><marker id="ah" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8z" fill="#9aa6ba"/></marker></defs>
    <rect x="20" y="168" width="300" height="330" rx="14" fill="none" stroke="#6b5fd3" stroke-dasharray="6 5" stroke-width="1.5"/>
    <text x="30" y="160" font-size="11" fill="#6b5fd3" font-weight="700">ONE TRANSFORMER BLOCK</text>
    <line x1="300" y1="590" x2="300" y2="70" stroke="#c5cfdd" stroke-width="6" stroke-linecap="round"/>
    <text x="312" y="330" font-size="10" fill="#7a879e" transform="rotate(90 312 330)">residual stream</text>`;
  for (let i = 0; i < PARTS.length - 1; i++) {
    const a = PARTS[i], b = PARTS[i + 1];
    inner += `<line x1="160" y1="${a.y}" x2="160" y2="${b.y + (b.small ? 30 : 44)}" stroke="#9aa6ba" stroke-width="2" marker-end="url(#ah)"/>`;
  }
  for (const p of PARTS) {
    const hgt = p.small ? 30 : 44, w = p.small ? 160 : 240;
    inner += `<g class="blk" data-id="${p.id}"><rect x="${160 - w / 2}" y="${p.y}" width="${w}" height="${hgt}" rx="10" fill="${p.color}" stroke="${p.stroke}" stroke-width="1.5"/>
      <text x="160" y="${p.y + hgt / 2 + 4.5}" text-anchor="middle" font-size="${p.small ? 12 : 13.5}" font-weight="${p.small ? 500 : 700}" fill="#17223b">${p.label}</text></g>`;
  }
  svg.innerHTML = inner;

  const panel = h('div.card.flat', { style: { minHeight: '200px' } });
  const select = (id) => {
    const p = PARTS.find((x) => x.id === id);
    svg.querySelectorAll('.blk').forEach((g) => g.classList.toggle('active', g.dataset.id === id));
    panel.replaceChildren(h('div.step-anim',
      h('div.label-sm', 'Selected part'),
      h('h2', { style: { margin: '4px 0 10px', color: p.stroke } }, p.label),
      h('p', html(p.text)),
      h('a.btn.sm', { href: `#${p.link}` }, 'Go to this part →')));
  };
  svg.querySelectorAll('.blk').forEach((g) => g.addEventListener('click', () => select(g.dataset.id)));

  root.append(section({
    meta,
    title: 'Inside a Transformer block',
    lede: 'Stage 2 is where the "thinking" happens. It\'s built from one repeating unit, the <b>Transformer block</b>, stacked many times. Here\'s the map before we explore each piece.',
    children: [
      explain(
        `<p>The <span class="term" data-term="transformer">Transformer</span> was introduced by Google researchers in 2017 in a paper called <i>"Attention Is All You Need"</i>. Nearly every modern LLM uses it.</p>
         <p>Each block does two things in order: <b style="color:var(--teal-700)">attention</b> (tokens share information with each other), then an <b style="color:var(--green-700)">MLP</b> (each token processes what it gathered). Both <b>add</b> their results onto a running vector for each token, called the <span class="term" data-term="residual">residual stream</span>.</p>`,
        'A team editing a shared document in rounds. In every round, each member first reads the others\' notes (attention), then thinks alone and adds their own notes (MLP). After 12 rounds, the document is full of insight.',
      ),
      card({
        title: 'Click any part of the block',
        sub: 'Data flows from the bottom (input) to the top (output), like in the original paper\'s diagram.',
        badges: [badge('real', 'This is GPT-2\'s real architecture.')],
        children: [h('div.tf-wrap', svg, panel)],
      }),
      card({
        title: 'How big are these models?',
        sub: 'Same basic recipe, very different scale. We use GPT-2 small throughout this site because it\'s open and small enough to inspect completely.',
        badges: [badge('real', 'Published architecture numbers. Closed models like GPT-4, Claude and Gemini don\'t publish theirs.')],
        children: [h('table.size-table',
          h('thead', h('tr', h('th', 'Model'), h('th', 'Parameters'), h('th', 'Layers'), h('th', 'Vector size'), h('th', 'Heads / layer'), h('th', 'Context (tokens)'))),
          h('tbody', MODELS.map(([n, p, l, d, hd, c, hl]) => h('tr' + (hl ? '.hl' : ''), h('td', n), h('td', p), h('td', l), h('td', d), h('td', hd), h('td', c))))),
          h('p.small.muted', { style: { marginTop: '10px' } }, `GPT-2 small exactly: ${info.params.toLocaleString()} parameters · ${info.layers} layers · ${info.heads} heads of size ${info.dHead} · MLP size ${info.dMLP.toLocaleString()} · vocabulary ${info.vocab.toLocaleString()}.`)],
      }),
      deeper('What is a "parameter"?', `
        <p>A <span class="term" data-term="parameter">parameter</span> (or weight) is a single learned number. The embedding table alone is 50,257 × 768 ≈ 38.6 million of GPT-2\'s 124 million. Each attention layer has about 2.4 million, and each MLP about 4.7 million. Training (Stage 4) is the process of finding good values for all of them.</p>`),
      keyIdea('<p>Only <b>attention</b> moves information between tokens. Everything else works on each token separately. Remember that, because it\'s why attention is the heart of the Transformer. Let\'s open it up.</p>'),
    ],
  }));
  select('attn');
}
