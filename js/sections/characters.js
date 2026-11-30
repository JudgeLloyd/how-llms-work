import { h, html, section, explain, card, badge, tryThis, keyIdea, deeper } from '../ui.js';
import { state } from '../state.js';

const EXAMPLES = [
  ['English', 'cat'],
  ['Spanish', 'año'],
  ['Chinese', '猫咪'],
  ['Arabic', 'قطة'],
  ['Hindi', 'बिल्ली'],
  ['Emoji', '🐱👍'],
];

export function render(root, meta) {
  const input = h('input.text-input', { value: state.sentence, maxlength: 80, 'aria-label': 'Text to inspect' });
  const grid = h('div.char-grid');
  const stats = h('div.stat-row');

  const paint = () => {
    const text = input.value;
    const chars = [...text];
    const enc = new TextEncoder();
    let totalBytes = 0;
    grid.replaceChildren(...chars.map((c, i) => {
      const bytes = [...enc.encode(c)];
      totalBytes += bytes.length;
      return h('div.char-cell', { style: { animationDelay: `${i * 18}ms` }, 'data-tip': `"${c === ' ' ? 'space' : c}"<br>Unicode code point <b>U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}</b> (${c.codePointAt(0)})<br>Stored as <b>${bytes.length} byte${bytes.length > 1 ? 's' : ''}</b> in UTF-8` },
        h('span.glyph', c === ' ' ? '␣' : c),
        h('span.cp', `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`),
        h('span.bytes', bytes.map((b) => h(`span.byte.b${bytes.length}`, b.toString(16).toUpperCase().padStart(2, '0')))),
      );
    }));
    stats.replaceChildren(
      h('div.stat', h('b', chars.length), h('span', 'characters')),
      h('div.stat', h('b', totalBytes), h('span', 'UTF-8 bytes')),
      h('div.stat', h('b', (totalBytes / Math.max(chars.length, 1)).toFixed(2)), h('span', 'bytes per character')),
    );
  };
  input.addEventListener('input', paint);

  root.append(section({
    meta,
    title: 'Text is just characters',
    lede: 'Before an AI can read anything, the text has to become numbers. Luckily, computers already store every letter as a number.',
    children: [
      explain(
        `<p>Every character in every writing system has an official number, given to it by a standard called <span class="term" data-term="unicode">Unicode</span>. "A" is 65, "é" is 233, "猫" (cat in Chinese) is 29,483.</p>
         <p>To save those numbers in a file, computers use <span class="term" data-term="utf8">UTF-8</span>, which stores English letters in <b>1 byte</b>, but most other scripts in <b>2, 3, or even 4 bytes</b>. Keep that in mind: it is the first place where English gets an advantage, and it matters later.</p>`,
        'A giant international phone book: every symbol humans write, from "a" to "ب" to "😀", has its own unique number.',
      ),
      card({
        title: 'Look inside your text',
        sub: 'Each box is one character: the symbol, its Unicode number, and the bytes used to store it. Hover a box for details.',
        badges: [badge('real', 'Computed live by your browser\'s built-in UTF-8 encoder.'), badge('live')],
        children: [
          input,
          h('div', { style: { height: '14px' } }),
          tryThis(EXAMPLES.map(([lang, ex]) => ({ label: `${lang}: ${ex}`, run: () => { input.value = ex; paint(); } })), 'Try other scripts'),
          h('div', { style: { height: '14px' } }),
          stats,
          h('div', { style: { height: '14px' } }),
          grid,
          h('div.row.small.muted', { style: { marginTop: '12px' } }, 'Byte colours: ',
            h('span.byte.b1', { style: { padding: '1px 6px', borderRadius: '3px', color: '#fff' } }, '1 byte'),
            h('span.byte.b2', { style: { padding: '1px 6px', borderRadius: '3px', color: '#fff' } }, '2 bytes'),
            h('span.byte.b3', { style: { padding: '1px 6px', borderRadius: '3px', color: '#fff' } }, '3 bytes'),
            h('span.byte.b4', { style: { padding: '1px 6px', borderRadius: '3px', color: '#fff' } }, '4 bytes')),
        ],
      }),
      deeper('Why not just feed characters (or bytes) straight into the model?', `
        <p>You could, and some research models do! But it makes sequences very long. "The cat sat on the mat" is 22 characters but only 6 tokens. Since the work a Transformer does grows with the <i>square</i> of the sequence length (every token looks at every other token), shorter sequences are far cheaper.</p>
        <p>Whole words don't work either: there are millions of them across all languages, and new ones appear every day ("rizz", "COVID"). <b>Tokens</b> are the compromise between the two, which is the next section.</p>`),
      keyIdea('<p>Text already exists as numbers (code points and bytes). But these numbers carry <b>no meaning</b>: 65 ("A") isn\'t "closer" to 66 ("B") in any useful sense. The model will need a much smarter representation, and that\'s where we\'re heading.</p>'),
    ],
  }));
  paint();
}
