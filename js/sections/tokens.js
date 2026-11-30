import { h, html, section, explain, card, badge, tryThis, keyIdea, deeper, tokenChips, showTok } from '../ui.js';
import { state, tokenize, TOKENIZERS } from '../state.js';
import { quiz } from '../quiz.js';

const TRIES = [
  ['A long word', 'unbelievably'],
  ['Strawberry', 'How many r\'s are in strawberry?'],
  ['Numbers', 'In 2024, 1234567 people paid $19.99'],
  ['Capitals', 'cat Cat CAT  cat'],
  ['Made-up word', 'The flibbertigibbet snorgled'],
  ['Code', 'for (let i = 0; i < 10; i++) {}'],
  ['Spanish', 'El gato se sentó en la alfombra'],
  ['Emoji', 'I ❤️ 🐈'],
];

export async function render(root, meta) {
  let tokKey = 'gpt2';
  const input = h('textarea.text-input', { rows: 2, 'aria-label': 'Text to tokenize' }, state.sentence);
  const chipsBox = h('div', { style: { minHeight: '48px' } });
  const stats = h('div.stat-row');
  const idsBox = h('div.mono.small.muted', { style: { wordBreak: 'break-all' } });
  let showIds = false;

  const seg = h('div.seg', Object.entries(TOKENIZERS).map(([k, t]) =>
    h('button', { type: 'button', class: k === tokKey ? 'active' : '', onclick: (e) => {
      tokKey = k; seg.querySelectorAll('button').forEach((b) => b.classList.remove('active')); e.target.classList.add('active'); paint();
    } }, t.label)));
  const idToggle = h('label.toggle', h('input', { type: 'checkbox', onchange: (e) => { showIds = e.target.checked; paint(); } }), 'Show token IDs');

  let seq = 0;
  async function paint() {
    const my = ++seq;
    const text = input.value;
    const { ids, tokens, vocabularySize } = await tokenize(text, tokKey);
    if (my !== seq) return;
    chipsBox.replaceChildren(tokens.length ? tokenChips(tokens, { ids, showIds }) : h('span.muted', 'Type something above…'));
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    stats.replaceChildren(
      h('div.stat', h('b', [...text].length), h('span', 'characters')),
      h('div.stat', h('b', words), h('span', 'words (split on spaces)')),
      h('div.stat', { style: { '--c': 'var(--stage-1)' } }, h('b', tokens.length), h('span', 'tokens')),
      h('div.stat', h('b', tokens.length ? ([...text].length / tokens.length).toFixed(1) : '–'), h('span', 'characters per token')),
      h('div.stat', h('b', vocabularySize.toLocaleString()), h('span', 'tokens in this vocabulary')),
    );
    idsBox.textContent = `What the model receives: [${ids.join(', ')}]`;
  }
  input.addEventListener('input', paint);

  // spaces & capitals comparison table
  const variants = [' cat', 'cat', ' Cat', 'Cat', ' CAT', ' cats', ' catastrophe'];
  const cmpBody = h('tbody');
  const g = await tokenize('x', 'gpt2'); // warm
  void g;
  for (const v of variants) {
    const { ids, tokens } = await tokenize(v, 'gpt2');
    cmpBody.append(h('tr',
      h('td', h('code', `"${showTok(v)}"`)),
      h('td', tokenChips(tokens)),
      h('td.mono', ids.join(', ')),
    ));
  }

  root.append(section({
    meta,
    title: 'Tokenization',
    lede: 'LLMs don\'t read letters or words. They read <b>tokens</b>: chunks of text that are usually a whole common word, or a piece of a rarer one.',
    children: [
      explain(
        `<p>A <span class="term" data-term="tokenizer">tokenizer</span> chops text into <span class="term" data-term="token">tokens</span> using a fixed list of about 50,000–200,000 pieces called the <span class="term" data-term="vocabulary">vocabulary</span>. Common words like " the" are one token. Rarer words get split into familiar parts: GPT-4 reads "unbelievably" as "un" + "belie" + "vably".</p>
         <p>Notice that the space is usually <b>glued to the front</b> of the next word (we show spaces as <code>·</code>). As a rule of thumb, one token is about ¾ of an English word.</p>`,
        'LEGO bricks. Instead of a unique brick for every possible object, you get a big but limited set of standard bricks and build everything out of them.',
      ),
      card({
        title: 'Live tokenizer',
        sub: 'Type anything. These are the <b>real</b> tokenizers used by OpenAI\'s GPT-2, GPT-4 and GPT-4o. Hover a token to see its ID.',
        badges: [badge('real', 'Uses the real GPT-2 / GPT-4 / GPT-4o byte-pair encodings (via the open-source gpt-tokenizer library), running entirely in your browser.'), badge('live')],
        children: [
          h('div.row.between', { style: { marginBottom: '10px' } }, seg, idToggle),
          input,
          h('div', { style: { height: '12px' } }),
          tryThis(TRIES.map(([l, t]) => ({ label: l, run: () => { input.value = t; paint(); } }))),
          h('div', { style: { height: '16px' } }),
          chipsBox,
          h('div', { style: { height: '14px' } }),
          stats,
          h('div', { style: { height: '10px' } }),
          idsBox,
        ],
      }),
      card({
        title: 'Spaces and capitals matter',
        sub: 'To the model, these are completely different tokens with unrelated ID numbers. It has to <i>learn</i> that " cat" and "Cat" are related.',
        badges: [badge('real')],
        children: [h('table.size-table', h('thead', h('tr', h('th', 'Text'), h('th', 'GPT-2 tokens'), h('th', 'IDs'))), cmpBody)],
      }),
      deeper('Why can\'t ChatGPT count the r\'s in "strawberry"?', `
        <p>Try the "Strawberry" example above. In the middle of a sentence, " strawberry" is <b>one single token</b> in all three tokenizers, so the model receives one ID number, <b>not ten letters</b>. Typed on its own without a space, GPT-4 splits it into <code>str</code> + <code>aw</code> + <code>berry</code>, still nothing like individual letters. To count the r's it has to have memorised how each token is spelled, which is surprisingly hard. The same thing explains why LLMs can struggle with arithmetic on long numbers, rhymes, and reversing words: they never see the individual characters.</p>`),
      quiz({
        q: 'Why does an LLM sometimes struggle to count letters in a word?',
        options: [
          ['It wasn\'t trained on enough English text', false, 'Not quite. Even models trained on trillions of English words have this issue.'],
          ['It sees tokens (chunks of letters) as single numbers, not individual letters', true, 'Exactly! A word like " strawberry" arrives as a single token ID, so the letters are hidden inside it.'],
          ['Counting requires an internet connection', false, 'Nope. The model doesn\'t look anything up; it\'s about how the text is represented.'],
        ],
      }),
      keyIdea('<p>Tokenization is the model\'s "eyes". Everything downstream only ever sees a list of token IDs, so how text gets split affects cost, speed, and even what the model finds easy or hard. Next: how is this vocabulary actually <b>built</b>?</p>'),
    ],
  }));
  await paint();
}
