import { h, html, section, explain, keyIdea, badge, tokenChips, vectorStrip, showTok } from '../ui.js';
import { state, tokenize, getExample } from '../state.js';

export async function render(root, meta) {
  const sentence = state.sentence;
  const { ids, tokens } = await tokenize(sentence, 'gpt2');
  const cat = await getExample('cat');

  // fake-but-deterministic little vectors for the "embedding" preview
  const fakeVec = (id, n = 16) => Array.from({ length: n }, (_, i) => Math.sin(id * 0.37 + i * 1.7) * Math.cos(id * 0.11 + i));

  const steps = [
    { n: 1, sc: 'var(--stage-1)', soft: 'var(--stage-1-soft)', name: 'Characters', sub: 'Text arrives as raw characters', href: 'characters',
      body: () => [h('p', 'The model receives plain text. Under the hood, every character is already a number (a Unicode code point).'),
        h('div.demo', [...sentence].map((c) => `${c === ' ' ? '·' : c}=${c.codePointAt(0)}`).join('  '))] },
    { n: 1, sc: 'var(--stage-1)', soft: 'var(--stage-1-soft)', name: 'Tokens', sub: 'Text is chopped into pieces', href: 'tokens',
      body: () => [h('p', 'A tokenizer splits the text into tokens: common words, word pieces, or punctuation.'), tokenChips(tokens, { ids })] },
    { n: 1, sc: 'var(--stage-1)', soft: 'var(--stage-1-soft)', name: 'Token IDs', sub: 'Each piece becomes a number', href: 'token-ids',
      body: () => [h('p', 'Each token is looked up in a fixed vocabulary and replaced by its ID number. This is all the model ever sees.'),
        h('div.demo', `[${ids.join(', ')}]`)] },
    { n: 1, sc: 'var(--stage-1)', soft: 'var(--stage-1-soft)', name: 'Embeddings', sub: 'Numbers become meaning-vectors', href: 'embeddings',
      body: () => [h('p', html('Each ID picks out a row of a giant table: a list of <b>768 numbers</b> (in GPT-2) describing that token. Similar words get similar lists. Position information is added too.')),
        h('div.stack', tokens.slice(0, 6).map((t, i) => vectorStrip(fakeVec(ids[i]), { label: showTok(t), cell: 16, height: 20 }))),
        h('p.small.muted', 'Illustrative preview: 16 of 768 numbers per token (colour = value). The real GPT-2 values are in the Embeddings section.')] },
    { n: 2, sc: 'var(--stage-2)', soft: 'var(--stage-2-soft)', name: 'Attention', sub: 'Tokens look at each other', href: 'attention',
      body: () => [h('p', html('In each layer, every token "looks back" at the earlier tokens and gathers information from the ones that matter. That way "it" can find out what it refers to, and "sat" can find out who sat.'))] },
    { n: 2, sc: 'var(--stage-2)', soft: 'var(--stage-2-soft)', name: 'MLP', sub: 'Each token is processed', href: 'mlp',
      body: () => [h('p', 'Then each token\'s vector goes through a small neural network (an MLP) that applies stored knowledge: patterns, facts, grammar.')] },
    { n: 2, sc: 'var(--stage-2)', soft: 'var(--stage-2-soft)', name: '× 12 layers', sub: 'Repeat, refining each time', href: 'logit-lens',
      body: () => [h('p', html('Attention + MLP together form one <b>layer</b>. GPT-2 stacks 12; modern models stack around 100. With every layer the model\'s "understanding" of each token gets richer.'))] },
    { n: 3, sc: 'var(--stage-3)', soft: 'var(--stage-3-soft)', name: 'Prediction', sub: 'Scores for every possible next token', href: 'logits',
      body: () => [h('p', html(`The final vector of the <b>last</b> token is compared against every token in the vocabulary to score which should come next. For <i>"${cat.text}"</i>, real GPT-2 gives:`)),
        h('div.demo', cat.finalTop.slice(0, 6).map((t) => `"${t.token}" ${(t.p * 100).toFixed(1)}%`).join('   '))] },
    { n: 3, sc: 'var(--stage-3)', soft: 'var(--stage-3-soft)', name: 'Output', sub: 'Pick one, append, repeat', href: 'generation',
      body: () => [h('p', 'One token is picked (sometimes the top one, sometimes a random but likely one), added to the text, and the whole process runs again for the next token. That is how full answers are written, one token at a time.')] },
  ];

  const detail = h('div.pipe-detail');
  const pipe = h('div.pipeline');
  let active = 0;
  const select = (i) => {
    active = i;
    [...pipe.querySelectorAll('.pipe-step')].forEach((b, k) => b.classList.toggle('active', k === i));
    const s = steps[i];
    detail.replaceChildren(h('div.step-anim',
      h('h3', `${i + 1}. ${s.name}`), ...s.body(),
      h('a.btn.sm', { href: `#${s.href}`, style: { marginTop: '10px' } }, s.href === 'coming-next' ? 'Preview what\'s coming →' : 'Explore this step in detail →')));
  };
  steps.forEach((s, i) => {
    if (i) pipe.append(h('span.pipe-arrow', '→'));
    pipe.append(h('button.pipe-step', {
      type: 'button', style: { '--sc': s.sc, '--sc-soft': s.soft }, onclick: () => select(i),
    }, h('span.pn', `STAGE ${s.n}`), h('b', s.name), h('small', s.sub)));
  });

  let timer = null;
  const playBtn = h('button.btn.sm', { onclick: () => {
    if (timer) { clearInterval(timer); timer = null; playBtn.textContent = '▶ Auto-play'; return; }
    playBtn.textContent = '⏸ Pause';
    select(0);
    timer = setInterval(() => { if (active >= steps.length - 1) { clearInterval(timer); timer = null; playBtn.textContent = '▶ Auto-play'; return; } select(active + 1); }, 3200);
  } }, '▶ Auto-play');

  root.append(section({
    meta,
    title: 'The big picture',
    lede: 'Before zooming in, here is the whole journey your sentence takes. Click each step (or press auto-play) to see what happens to <b>your</b> sentence.',
    children: [
      explain(
        `<p>A <span class="term" data-term="llm">large language model</span> is, at its core, a <b>next-word predictor</b>. You give it text; it gives back a probability for every possible next <span class="term" data-term="token">token</span>. To write a whole answer it just repeats that, one token at a time.</p>
         <p>Inside, the work happens in three big stages, which match the shapes in our logo: it <b style="color:var(--stage-1)">reads</b> the text and turns it into numbers, <b style="color:var(--stage-2)">processes</b> those numbers through many layers, then <b style="color:var(--stage-3)">writes</b> a prediction.</p>`,
        'Your phone keyboard\'s "next word" suggestions, but scaled up enormously: trained on a large share of the internet, with billions of adjustable settings instead of a simple word list.',
      ),
      h('section.card',
        h('div.card-head', h('div', h('h3', 'Your sentence\'s journey'), h('p.card-sub', html(`Sentence: <b>"${sentence.replace(/</g, '&lt;')}"</b>. Change it any time with the ✎ button at the top.`))),
          h('div.badge-row', badge('real', 'Tokens and IDs are computed live with the real GPT-2 tokenizer; predictions come from real GPT-2.'), playBtn)),
        pipe, detail,
      ),
      keyIdea('<p><b>The one idea to remember:</b> an LLM never "sees" words. It sees numbers, does a huge amount of multiplication and addition with them, and outputs numbers (probabilities) that are turned back into text. Everything that follows explains how those numbers can capture meaning.</p>'),
    ],
  }));
  select(0);
  return () => clearInterval(timer);
}
