import { h, html, section, explain, card, badge, keyIdea, deeper, showTok, pct, fmt, escapeHtml, sleep } from '../ui.js';
import { state, getTokenizer } from '../state.js';
import { modelGate, evaluate, filteredDistribution, sample } from '../model/client.js';
import { quiz } from '../quiz.js';

const PRESETS = [
  { label: 'Greedy (always the top token)', t: 0, k: 0, p: 1 },
  { label: 'Focused', t: 0.5, k: 0, p: 0.9 },
  { label: 'Balanced (typical chatbot)', t: 0.8, k: 0, p: 0.95 },
  { label: 'Creative', t: 1.2, k: 0, p: 1 },
  { label: 'Chaos', t: 2, k: 0, p: 1 },
];

export async function render(root, meta) {
  const tok = await getTokenizer('gpt2');
  const name = (i) => showTok(tok.decode([i]));
  let logits = null;
  let ids = [];
  let alive = true;
  const S = { t: 1, k: 0, p: 1 };

  const input = h('input.text-input', { value: state.sentence, maxlength: 200, 'aria-label': 'Prompt' });
  const runBtn = h('button.btn.primary', { onclick: () => run() }, 'Run ▸');
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });

  const tS = h('input', { type: 'range', min: 0, max: 2, step: 0.05, value: S.t });
  const kS = h('input', { type: 'range', min: 0, max: 100, step: 1, value: S.k });
  const pS = h('input', { type: 'range', min: 0.05, max: 1, step: 0.01, value: S.p });
  const tO = h('output'), kO = h('output'), pO = h('output');
  for (const [el, key] of [[tS, 't'], [kS, 'k'], [pS, 'p']]) el.addEventListener('input', () => { S[key] = +el.value; paint(); });

  const presetRow = h('div.chip-row', PRESETS.map((pr) => h('button.chip', { onclick: () => { Object.assign(S, { t: pr.t, k: pr.k, p: pr.p }); paint(); } }, pr.label)));
  const barsBox = h('div');
  const statsBox = h('div.stat-row');
  const dice = h('div');
  const contBox = h('div.stack');

  async function run() {
    ids = tok.encode(input.value);
    if (!ids.length) return;
    runBtn.disabled = true;
    const r = await evaluate(ids, { session: 'sampling' });
    runBtn.disabled = false;
    logits = r.logits;
    dice.replaceChildren();
    contBox.replaceChildren();
    paint();
  }

  function paint() {
    tS.value = S.t; kS.value = S.k; pS.value = S.p;
    tO.textContent = S.t === 0 ? '0 (greedy)' : fmt(S.t, 2);
    kO.textContent = S.k === 0 ? 'off' : S.k;
    pO.textContent = S.p >= 1 ? 'off' : fmt(S.p, 2);
    if (!logits) return;
    const d = filteredDistribution(logits, { temperature: S.t, topK: S.k, topP: S.p });
    const orig = filteredDistribution(logits, { temperature: 1 });
    const show = orig.order.slice(0, 16);
    const max = Math.max(...show.map((i) => Math.max(d.probs[i], orig.raw[i])), 0.05);
    barsBox.replaceChildren(h('div.samp-bars', show.map((i) => {
      const cut = !d.keepSet.has(i) && (S.k > 0 || S.p < 1);
      const zero = d.probs[i] < 1e-6;
      return h('div.samp-row' + (cut || zero ? '.cut' : ''),
        h('span.mono', `"${name(i)}"`),
        h('span.samp-track',
          h('i.ghost', { style: { width: `${(orig.raw[i] / max) * 100}%` } }),
          h('i.now', { style: { width: `${(d.probs[i] / max) * 100}%` } })),
        h('span.mono.small', cut ? 'cut' : pct(d.probs[i])));
    })));
    // entropy-based "effective number of choices"
    let H = 0, kept = 0;
    for (let i = 0; i < d.probs.length; i++) { const p = d.probs[i]; if (p > 0) { H -= p * Math.log(p); if (p > 1e-4) kept++; } }
    statsBox.replaceChildren(
      h('div.stat', { style: { '--c': 'var(--stage-3)' } }, h('b', pct(d.probs[show[0]], 1)), h('span', `chance of the top token "${name(show[0])}"`)),
      h('div.stat', h('b', fmt(Math.exp(H), 1)), h('span', 'effective number of choices (how "spread out" the dice are)')),
      h('div.stat', h('b', (S.k > 0 || S.p < 1) ? d.kept.length : kept.toLocaleString()), h('span', (S.k > 0 || S.p < 1) ? 'tokens allowed after top-k / top-p' : `token${kept === 1 ? '' : 's'} with at least a 0.01% chance`)),
    );
  }

  async function roll() {
    if (!logits) return;
    const d = filteredDistribution(logits, { temperature: S.t, topK: S.k, topP: S.p });
    const tally = new Map();
    const chips = h('div.tok-row');
    const tallyBox = h('div');
    dice.replaceChildren(h('div.label-sm', `30 random draws with T=${S.t}${S.k ? `, top-k=${S.k}` : ''}${S.p < 1 ? `, top-p=${S.p}` : ''}`), h('div', { style: { height: '6px' } }), chips, h('div', { style: { height: '10px' } }), tallyBox);
    for (let n = 0; n < 30 && alive; n++) {
      const i = sample(d.probs);
      tally.set(i, (tally.get(i) || 0) + 1);
      chips.append(h('span.tok', { style: { background: 'var(--green-100)' } }, name(i)));
      tallyBox.textContent = [...tally].sort((a, b) => b[1] - a[1]).map(([i2, c]) => `"${name(i2)}" ×${c}`).join('   ');
      await sleep(45);
    }
  }

  async function continuations() {
    if (!ids.length) return;
    contBox.replaceChildren(h('p.small.muted', 'Writing 3 continuations of 20 tokens each…'));
    const outs = [];
    for (let run2 = 0; run2 < 3 && alive; run2++) {
      const seq = [...ids];
      const line = h('div.cont-line', h('span.muted', escapeHtml(input.value)), h('b', ''));
      outs.push(line);
      contBox.replaceChildren(...outs);
      for (let n = 0; n < 20 && alive; n++) {
        const r = await evaluate(seq, { session: `samp-cont-${run2}` });
        const d = filteredDistribution(r.logits, { temperature: S.t, topK: S.k, topP: S.p });
        const next = sample(d.probs);
        if (next === 50256) break;
        seq.push(next);
        line.lastChild.textContent = tok.decode(seq.slice(ids.length));
      }
    }
  }

  root.append(section({
    meta,
    title: 'Sampling and temperature: choosing a word',
    lede: 'The model gives probabilities, not a decision. How the next token is actually <b>picked</b> is up to us, and the settings make the difference between boring, sensible and unhinged.',
    children: [
      explain(
        `<p>The simplest strategy, <b>greedy</b>, always takes the most likely token. It sounds smart, but it makes text repetitive and dull. So most chatbots <b>roll weighted dice</b> instead: a token with 30% probability gets picked 30% of the time.</p>
         <p>Three knobs reshape the dice before rolling:</p>
         <ul><li><b>Temperature</b> sharpens (low) or flattens (high) the probabilities.</li><li><b>Top-k</b> only allows the k most likely tokens.</li><li><b>Top-p</b> only allows the smallest set of top tokens whose probabilities add up to p (e.g. 90%).</li></ul>`,
        'Choosing where to eat. Greedy = always your #1 favourite restaurant. Low temperature = almost always the favourite, occasionally #2. High temperature = anything goes, even that place you rated 2 stars. Top-k = "only consider my top 5".',
      ),
      card({
        title: 'Sampling lab',
        sub: 'Light bars = the model\'s original probabilities; dark bars = after your settings. Uses live GPT-2.',
        badges: [badge('real'), badge('live')],
        children: [
          h('div.row', input, runBtn),
          h('div', { style: { height: '14px' } }),
          presetRow,
          h('div', { style: { height: '14px' } }),
          h('div.grid-2',
            h('div.stack',
              h('div.slider-row', h('span.label-sm', { style: { minWidth: '92px' } }, 'Temperature'), tS, tO),
              h('div.slider-row', h('span.label-sm', { style: { minWidth: '92px' } }, 'Top-k'), kS, kO),
              h('div.slider-row', h('span.label-sm', { style: { minWidth: '92px' } }, 'Top-p'), pS, pO),
              statsBox,
            ),
            h('div', h('div.label-sm', 'Next-token probabilities (top 16)'), h('div', { style: { height: '8px' } }), barsBox)),
        ],
      }),
      card({
        title: 'Roll the dice',
        sub: 'Draw 30 tokens from the distribution above. At temperature 0 you get the same token every time; at high temperature, rare tokens start to appear.',
        badges: [badge('real'), badge('live')],
        children: [h('button.btn.primary', { onclick: roll }, '🎲 Sample 30 times'), h('div', { style: { height: '12px' } }), dice],
      }),
      card({
        title: 'Same prompt, three different stories',
        sub: 'Let GPT-2 write 20 tokens three times with your current settings. Compare temperature 0 (all three identical) with 0.8 and 1.8.',
        badges: [badge('real'), badge('live')],
        children: [h('button.btn.primary', { onclick: continuations }, '✍️ Write 3 continuations'), h('div', { style: { height: '12px' } }), contBox],
      }),
      deeper('What temperature actually does to the math', `
        <div class="formula">p<sub>i</sub> = e<sup>logit<sub>i</sub> / T</sup> / Σ<sub>j</sub> e<sup>logit<sub>j</sub> / T</sup></div>
        <p>Dividing every logit by T before softmax: <b>T &lt; 1</b> stretches the gaps between scores (the favourite wins more often); <b>T &gt; 1</b> squeezes them together (long shots get a real chance); <b>T → 0</b> becomes greedy. That\'s why the same question to a chatbot can give different answers each time, and why API users set temperature 0 when they want repeatable output.</p>`),
      quiz({
        q: 'You want a chatbot to give the most consistent, repeatable answers. What do you set?',
        options: [
          ['Temperature 0 (greedy)', true, 'Yes. Always taking the top token makes the output (nearly) deterministic.'],
          ['Temperature 2', false, 'That flattens the distribution and makes output very random.'],
          ['Top-k = 50,257', false, 'That allows every token, which is no restriction at all.'],
        ],
      }),
      keyIdea('<p>Picking one token isn\'t the end. The chosen token gets <b>added to the text</b>, and the whole model runs again to pick the next one. That loop is how every chatbot answer gets written.</p>'),
    ],
  }));

  const gate = modelGate(() => { gate.replaceWith(h('span')); run(); });
  root.querySelector('.sec-body').prepend(gate);
  paint();
  return () => { alive = false; };
}
