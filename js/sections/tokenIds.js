import { h, html, section, explain, card, badge, keyIdea, deeper, tokenChips, showTok, tokenColor, sleep } from '../ui.js';
import { state, tokenize, getTokenizer } from '../state.js';

export async function render(root, meta) {
  const tok = await getTokenizer('gpt2');
  const VOCAB = tok.vocabularySize; // 50257
  const { ids, tokens } = await tokenize(state.sentence, 'gpt2');

  // --- animated text → ids
  const flow = h('div.id-flow');
  let alive = true;
  async function animateFlow() {
    flow.replaceChildren();
    for (let i = 0; i < tokens.length && alive; i++) {
      flow.append(h('span.tok', { style: { background: tokenColor(i) } }, showTok(tokens[i])));
      await sleep(260);
    }
    if (!alive) return;
    flow.append(h('span', { style: { fontSize: '22px', color: 'var(--text-3)' } }, '⟶'));
    for (let i = 0; i < ids.length && alive; i++) {
      flow.append(h('span.id-box', { style: { animationDelay: `${i * 60}ms` } }, ids[i]));
      await sleep(160);
    }
  }

  // --- vocabulary browser
  const win = h('div.vocab-window');
  const slider = h('input', { type: 'range', min: 0, max: VOCAB - 1, value: ids[0] ?? 464 });
  const out = h('output');
  const search = h('input.text-input', { placeholder: 'Find a token, e.g. " cat" or "ing"', style: { maxWidth: '320px', padding: '8px 12px', fontSize: '14px' } });
  const found = h('span.small.muted');
  let hit = null;
  function paintWindow(center) {
    center = Math.max(0, Math.min(VOCAB - 1, center));
    slider.value = center;
    out.textContent = center.toLocaleString();
    const start = Math.max(0, Math.min(VOCAB - 60, center - 20));
    win.replaceChildren(...Array.from({ length: 60 }, (_, k) => {
      const id = start + k;
      if (id >= VOCAB) return null;
      let s;
      try { s = tok.decode([id]); } catch { s = '?'; }
      return h('div' + (id === hit ? '.hit' : ''), h('b', id), h('span', showTok(s)));
    }).filter(Boolean));
    const el = win.querySelector('.hit');
    if (el) el.scrollIntoView({ block: 'nearest' });
  }
  slider.addEventListener('input', () => { hit = null; paintWindow(+slider.value); });
  search.addEventListener('change', () => {
    const q = search.value;
    if (!q) return;
    const enc = tok.encode(q);
    if (enc.length === 1) { hit = enc[0]; found.textContent = `"${showTok(q)}" is token #${hit}`; paintWindow(hit); }
    else found.textContent = `"${showTok(q)}" isn't a single token. It's ${enc.length} tokens: [${enc.join(', ')}]`;
  });

  const jumps = [
    ['First tokens (single bytes)', 0], ['Your first token', ids[0] ?? 0], ['" the"', 262], ['Somewhere in the middle', 25000], ['Last token', VOCAB - 1],
  ];

  root.append(section({
    meta,
    title: 'Token IDs and the vocabulary',
    lede: 'Each token is replaced by its position in the vocabulary, a single whole number. <b>This list of numbers is the only thing the model ever receives.</b>',
    children: [
      explain(
        `<p>The <span class="term" data-term="vocabulary">vocabulary</span> is a fixed, numbered list. In GPT-2 it has <b>${VOCAB.toLocaleString()}</b> entries: number 262 is " the", number 3797 is " cat", and the very last one, ${VOCAB - 1}, is a special <code>&lt;|endoftext|&gt;</code> marker that separates documents.</p>
         <p>Swapping tokens for <span class="term" data-term="token-id">IDs</span> is a simple lookup. But note: the numbers are just <b>labels</b>, not meanings. Token 3797 (" cat") isn't "more" than token 262 (" the"), and nearby IDs aren't related. The next step will fix that.</p>`,
        'Student ID numbers. They identify you uniquely, but student #1043 and student #1044 have nothing in common, and the number says nothing about who you are.',
      ),
      card({
        title: 'Your sentence becomes numbers',
        sub: `"${state.sentence.replace(/</g, '&lt;')}" → GPT-2 token IDs`,
        badges: [badge('real')],
        children: [flow, h('div', { style: { marginTop: '12px' } }, h('button.btn.sm', { onclick: animateFlow }, '↻ Replay'))],
      }),
      card({
        title: 'Browse the vocabulary',
        sub: 'Slide through all 50,257 tokens of GPT-2. The first 256 are single bytes; after that come the merges BPE learned, roughly in the order they were learned (most common first).',
        badges: [badge('real', 'Decoded live from the real GPT-2 vocabulary.')],
        children: [
          h('div.slider-row', h('span.label-sm', 'Token ID'), slider, out),
          h('div.row', { style: { margin: '10px 0' } }, ...jumps.map(([l, v]) => h('button.chip', { onclick: () => { hit = v; paintWindow(v); } }, l))),
          h('div.row', { style: { marginBottom: '12px' } }, search, found),
          win,
        ],
      }),
      deeper('What about the very first and last IDs?', `
        <p>IDs 0–255 are raw bytes. That guarantees any text can be encoded, even unknown scripts or emoji, by falling back to bytes. Early merges (low IDs) are things like <code>·t</code>, <code>he</code> and <code>in</code>; higher IDs are rarer, longer tokens. Some odd tokens exist because of quirks in the training data, like usernames that appeared thousands of times on Reddit. Researchers found that some of these "glitch tokens" made models behave strangely, because they were in the vocabulary but almost never seen during training.</p>`),
      keyIdea('<p>The model\'s input is now a short list of integers, like <code>[' + ids.join(', ') + ']</code>. These are <b>labels without meaning</b>. In the next section each ID gets turned into a long list of numbers that actually <i>does</i> capture meaning: an embedding.</p>'),
    ],
  }));
  paintWindow(+slider.value);
  animateFlow();
  return () => { alive = false; };
}
