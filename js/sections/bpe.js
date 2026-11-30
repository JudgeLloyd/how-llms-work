import { h, html, section, explain, card, badge, keyIdea, deeper, sleep, barList } from '../ui.js';

const CORPORA = {
  'Classic example': 'low low low low low lower lower newest newest newest newest newest newest widest widest widest',
  'Cats & hats': 'the cat sat on the mat the cat ate the hat that cat is fat the rat sat on that mat',
  'Spanish': 'el gato come el gato duerme la gata come la gata duerme el perro come',
  'Suffixes': 'playing played player plays jumping jumped jumper jumps walking walked walker walks',
};

export function render(root, meta) {
  let corpusText = CORPORA['Classic example'];
  let words = [];          // [{ syms: [...], count }]
  let merges = [];         // ['a + b → ab']
  let vocab = [];          // symbols
  let newSym = null;
  let running = false;
  let stopFlag = false;

  const corpusBox = h('div.bpe-corpus');
  const pairsBox = h('div');
  const mergesBox = h('div.merge-list');
  const vocabBox = h('div.vocab-chips');
  const status = h('div.small.muted');
  const textarea = h('textarea.text-input', { rows: 2, 'aria-label': 'Training text' }, corpusText);

  function reset() {
    stopFlag = true;
    corpusText = textarea.value.trim().toLowerCase();
    const counts = new Map();
    for (const w of corpusText.split(/\s+/).filter(Boolean)) counts.set(w, (counts.get(w) || 0) + 1);
    words = [...counts].map(([w, c]) => ({ syms: [...w], count: c }));
    merges = [];
    vocab = [...new Set(words.flatMap((w) => w.syms))].sort();
    newSym = null;
    paint();
  }

  function pairCounts() {
    const m = new Map();
    for (const w of words) for (let i = 0; i < w.syms.length - 1; i++) {
      const k = w.syms[i] + '\u0000' + w.syms[i + 1];
      m.set(k, (m.get(k) || 0) + w.count);
    }
    return [...m].sort((a, b) => b[1] - a[1]);
  }

  function paint(highlight) {
    corpusBox.replaceChildren(...words.map((w) => {
      const els = [];
      for (let i = 0; i < w.syms.length; i++) {
        const s = w.syms[i];
        let cls = 'span.bpe-sym';
        if (highlight && i < w.syms.length - 1 && s === highlight[0] && w.syms[i + 1] === highlight[1]) {
          els.push(h('span.bpe-sym.pair', s), h('span.bpe-sym.pair', w.syms[i + 1]));
          i++;
          continue;
        }
        if (newSym && s === newSym) cls += '.new';
        els.push(h(cls, s));
      }
      return h('div.bpe-word', els, h('span.count', `×${w.count}`));
    }));
    const pc = pairCounts().slice(0, 6);
    pairsBox.replaceChildren(pc.length
      ? barList(pc.map(([k, c], i) => ({ label: k.replace('\u0000', ' + '), value: c, note: `×${c}`, highlight: i === 0 })), { labelWidth: 110, color: 'var(--stage-1)' })
      : h('p.muted', 'No pairs left: every word is a single token.'));
    mergesBox.replaceChildren(...[...merges].reverse().map((m, i) => h('div', `${merges.length - i}. ${m}`)));
    vocabBox.replaceChildren(...vocab.map((v) => h('span' + (v === newSym ? '.new' : ''), v)));
    const total = words.reduce((s, w) => s + w.syms.length * w.count, 0);
    status.textContent = `Merges done: ${merges.length} · Vocabulary size: ${vocab.length} · The training text is now ${total} tokens long`;
  }

  async function step() {
    const pc = pairCounts();
    if (!pc.length) return false;
    const [a, b] = pc[0][0].split('\u0000');
    newSym = null;
    paint([a, b]);
    await sleep(650);
    const ab = a + b;
    for (const w of words) {
      const out = [];
      for (let i = 0; i < w.syms.length; i++) {
        if (i < w.syms.length - 1 && w.syms[i] === a && w.syms[i + 1] === b) { out.push(ab); i++; }
        else out.push(w.syms[i]);
      }
      w.syms = out;
    }
    merges.push(`${a} + ${b} → ${ab}   (seen ${pc[0][1]}×)`);
    if (!vocab.includes(ab)) vocab.push(ab);
    newSym = ab;
    paint();
    return true;
  }

  const stepBtn = h('button.btn.primary', { onclick: async () => { if (running) return; running = true; await step(); running = false; } }, 'Merge once ▸');
  const playBtn = h('button.btn', { onclick: async () => {
    if (running) { stopFlag = true; return; }
    running = true; stopFlag = false; playBtn.textContent = '⏸ Stop';
    while (!stopFlag && (await step())) await sleep(450);
    running = false; playBtn.textContent = '▶ Play all';
  } }, '▶ Play all');
  const resetBtn = h('button.btn', { onclick: () => { reset(); } }, '↺ Reset');

  root.append(section({
    meta,
    title: 'How tokenizers are built: Byte-Pair Encoding',
    lede: 'Where does the vocabulary come from? Nobody writes it by hand. It\'s <b>learned from data</b> with a simple, clever algorithm. Run it yourself.',
    children: [
      explain(
        `<p><span class="term" data-term="bpe">Byte-Pair Encoding (BPE)</span> starts with the smallest pieces, single characters, and repeats one simple rule:</p>
         <p><b>Find the pair of neighbouring pieces that appears most often, and glue it into a new piece.</b></p>
         <p>Do that tens of thousands of times over a huge amount of text, and frequent words ("the", "and") end up as single tokens, while rare words stay split into reusable parts.</p>`,
        'Inventing shorthand while taking notes. If you write "because" 50 times, you eventually start writing "bc". BPE does that automatically for every frequent letter combination.',
      ),
      card({
        title: 'BPE playground',
        sub: 'Press <b>Merge once</b> to watch one step: the most frequent pair lights up in <span style="background:#ffe8a8;padding:0 4px;border-radius:3px">yellow</span>, then becomes a new token in <span style="background:var(--green-300);padding:0 4px;border-radius:3px">green</span>.',
        badges: [badge('real', 'This is the actual BPE algorithm, running live in your browser.'), badge('illus', 'Real tokenizers train on billions of words and do 50,000–200,000 merges; this toy corpus is tiny so you can watch every step.')],
        children: [
          h('div.row', { style: { marginBottom: '10px' } }, h('span.label-sm', 'Training text:'),
            ...Object.keys(CORPORA).map((k) => h('button.chip', { onclick: () => { textarea.value = CORPORA[k]; reset(); } }, k))),
          textarea,
          h('div.row', { style: { margin: '12px 0' } }, stepBtn, playBtn, resetBtn, h('span.spacer'), status),
          h('div.label-sm', 'The training words, split into current tokens'),
          h('div', { style: { height: '6px' } }),
          corpusBox,
          h('div.grid-2', { style: { marginTop: '18px' } },
            h('div', h('div.label-sm', 'Most frequent neighbouring pairs'), h('div', { style: { height: '8px' } }), pairsBox),
            h('div', h('div.label-sm', 'Merge rules learned (newest first)'), h('div', { style: { height: '8px' } }), mergesBox),
          ),
          h('div', { style: { marginTop: '16px' } }, h('div.label-sm', 'Vocabulary (all tokens known so far)'), h('div', { style: { height: '6px' } }), vocabBox),
        ],
      }),
      deeper('How real tokenizers differ from this toy', `
        <ul>
          <li><b>Bytes, not characters.</b> GPT models start from the 256 possible <i>bytes</i>, so any text in any language (or emoji) can always be encoded, even if it was never seen in training.</li>
          <li><b>Spaces are part of tokens.</b> The space before a word is usually glued on, which is why " cat" and "cat" are different tokens.</li>
          <li><b>Pre-splitting rules.</b> Text is first split on things like spaces, punctuation, and digits so merges don't cross word boundaries.</li>
          <li><b>Scale.</b> GPT-2 learned 50,000 merges; GPT-4o's tokenizer has about 200,000 tokens.</li>
          <li><b>The training data decides everything.</b> Whatever language dominates the training text gets the most merges, and so the shortest token sequences. That leads directly to the next section…</li>
        </ul>`),
      keyIdea('<p>The vocabulary is a reflection of the text it was trained on. <b>Frequent things get their own tokens; rare things get chopped up.</b> If most of the training text is English, English gets the best deal.</p>'),
    ],
  }));
  reset();
  return () => { stopFlag = true; };
}
