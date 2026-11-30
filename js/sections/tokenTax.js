import { h, html, section, explain, card, badge, keyIdea, deeper, tokenChips } from '../ui.js';
import { tokenize, TOKENIZERS } from '../state.js';
import { quiz } from '../quiz.js';

// "The cat is sleeping on the warm mat." Translations drafted with AI assistance; editable in the UI.
export const LANGS = [
  ['English', 'en', 'The cat is sleeping on the warm mat.'],
  ['Spanish', 'es', 'El gato duerme sobre la alfombra tibia.'],
  ['French', 'fr', 'Le chat dort sur le tapis chaud.'],
  ['German', 'de', 'Die Katze schläft auf der warmen Matte.'],
  ['Vietnamese', 'vi', 'Con mèo đang ngủ trên tấm thảm ấm áp.'],
  ['Swahili', 'sw', 'Paka amelala juu ya mkeka wenye joto.'],
  ['Russian', 'ru', 'Кошка спит на тёплом коврике.'],
  ['Greek', 'el', 'Η γάτα κοιμάται στο ζεστό χαλάκι.'],
  ['Chinese', 'zh', '猫在温暖的垫子上睡觉。'],
  ['Japanese', 'ja', '猫が暖かいマットの上で寝ています。'],
  ['Korean', 'ko', '고양이가 따뜻한 매트 위에서 자고 있어요.'],
  ['Arabic', 'ar', 'القطة نائمة على السجادة الدافئة.'],
  ['Hindi', 'hi', 'बिल्ली गर्म चटाई पर सो रही है।'],
  ['Bengali', 'bn', 'বিড়ালটি গরম মাদুরের উপর ঘুমাচ্ছে।'],
  ['Tamil', 'ta', 'பூனை சூடான பாயில் தூங்குகிறது.'],
];

export async function render(root, meta) {
  let tokKey = 'gpt2';
  const rows = LANGS.map(([name, code, text]) => ({ name, code, text, counts: {} }));
  const tbody = h('tbody');
  const summary = h('div');
  const detail = h('div');
  let selected = rows.find((r) => r.code === 'hi');

  async function countAll() {
    for (const r of rows) for (const k of Object.keys(TOKENIZERS)) r.counts[k] = (await tokenize(r.text, k)).ids.length;
  }

  function multClass(m) { return m >= 3 ? 'hi' : m >= 1.6 ? 'mid' : 'lo'; }

  function paintTable() {
    const en = rows[0].counts[tokKey];
    const max = Math.max(...rows.map((r) => r.counts[tokKey]));
    tbody.replaceChildren(...rows.map((r) => {
      const c = r.counts[tokKey];
      const m = c / en;
      const inp = h('input', { value: r.text, dir: 'auto', lang: r.code, 'aria-label': `${r.name} text` });
      inp.addEventListener('change', async () => {
        r.text = inp.value;
        for (const k of Object.keys(TOKENIZERS)) r.counts[k] = (await tokenize(r.text, k)).ids.length;
        paintAll();
      });
      return h('tr', { style: { cursor: 'pointer', background: r === selected ? 'var(--stage-1-soft)' : '' }, onclick: (e) => { if (e.target.tagName !== 'INPUT') { selected = r; paintAll(); } } },
        h('td.lang', r.name),
        h('td.text', inp),
        h('td', h('div.tax-bar', h('i', { style: { width: `${(c / max) * 100}%`, background: m >= 3 ? '#f2b8be' : m >= 1.6 ? '#fbd9a6' : 'var(--green-300)' } }), h('span', `${c} tokens`))),
        h('td', h(`span.mult.${multClass(m)}`, `${m.toFixed(1)}×`)),
      );
    }));
  }

  function paintSummary() {
    const avg = (k) => {
      const en = rows[0].counts[k];
      const others = rows.slice(1).map((r) => r.counts[k] / en);
      return { avg: others.reduce((a, b) => a + b, 0) / others.length, worst: Math.max(...others), worstLang: rows.slice(1).reduce((a, r) => (r.counts[k] / en > a.counts[k] / en ? r : a)).name };
    };
    summary.replaceChildren(h('div.grid-3', Object.entries(TOKENIZERS).map(([k, t]) => {
      const s = avg(k);
      return h('div.stat', { style: { '--c': k === 'gpt2' ? 'var(--danger)' : k === 'cl100k' ? 'var(--warn)' : 'var(--real)' } },
        h('span', t.label), h('b', `${s.avg.toFixed(1)}×`),
        h('span', html(`average tokens vs English · worst: <b>${s.worstLang}</b> at ${s.worst.toFixed(1)}×`)));
    })));
  }

  async function paintDetail() {
    const r = selected;
    const en = rows[0];
    const [a, b] = await Promise.all([tokenize(en.text, tokKey), tokenize(r.text, tokKey)]);
    detail.replaceChildren(
      h('div.grid-2',
        h('div', h('div.label-sm', `English · ${a.ids.length} tokens`), h('div', { style: { height: '6px' } }), tokenChips(a.tokens, { ids: a.ids })),
        h('div', h('div.label-sm', `${r.name} · ${b.ids.length} tokens`), h('div', { style: { height: '6px' } }), tokenChips(b.tokens, { ids: b.ids })),
      ),
      h('p.small.muted', { style: { marginTop: '10px' } }, html('Pieces shown as <code>�</code> are partial characters: the tokenizer had no token for the whole character, so it fell back to raw bytes, and one character got split across several tokens.')),
    );
  }

  function paintAll() { paintTable(); paintSummary(); paintDetail(); }

  const seg = h('div.seg', Object.entries(TOKENIZERS).map(([k, t]) =>
    h('button', { type: 'button', class: k === tokKey ? 'active' : '', onclick: (e) => {
      tokKey = k; seg.querySelectorAll('button').forEach((b) => b.classList.remove('active')); e.target.classList.add('active'); paintAll();
    } }, t.label)));

  await countAll();

  root.append(section({
    meta,
    title: 'Global languages: the token tax',
    lede: 'The same sentence can cost <b>several times more tokens</b> depending on the language it\'s written in. Here\'s why that matters for the billions of people who don\'t speak English.',
    children: [
      explain(
        `<p>Remember: a tokenizer gives its shortest, most efficient tokens to whatever text was most common in its training data, which for most models is <b>English</b>. Other languages, especially ones using non-Latin scripts, get split into many more, smaller pieces.</p>
         <p>That\'s the <span class="term" data-term="token-tax">token tax</span>. Because AI companies <b>charge per token</b>, and models can only read a limited number of tokens at once, speakers of these languages pay more, get slower answers, and can fit less text into the model\'s memory.</p>`,
        'A taxi that charges per syllable instead of per kilometre. Same trip, same meaning, but some passengers\' languages just happen to have more "syllables" on the meter.',
      ),
      card({
        title: 'Same meaning, different price',
        sub: '"The cat is sleeping on the warm mat." in 15 languages. Click a row to compare its tokens with English. You can edit any translation.',
        badges: [badge('real', 'Token counts are computed live with the real tokenizers.'), badge('illus', 'Translations were drafted with AI assistance and may contain small errors. Edit them to correct or try your own.')],
        children: [
          h('div.row.between', { style: { marginBottom: '12px' } }, h('span.label-sm', 'Tokenizer'), seg),
          h('table.tax-table', h('thead', h('tr', h('th', 'Language'), h('th', 'Text (editable)'), h('th', 'Token count'), h('th', 'vs English'))), tbody),
        ],
      }),
      card({ title: 'Side by side', sub: 'English compared with the selected row, using the current tokenizer.', badges: [badge('real')], children: [detail] }),
      card({
        title: 'Newer tokenizers are fairer, but not equal',
        sub: 'Average "token tax" across the 14 non-English languages above, for three generations of OpenAI tokenizers.',
        badges: [badge('real')],
        children: [summary, h('p.small.muted', { style: { marginTop: '12px' } }, 'Bigger vocabularies trained on more multilingual data give other languages more whole-word tokens. GPT-4o\'s tokenizer (2024) cut the gap a lot compared with GPT-2 (2019), but many languages still pay more than English.')],
      }),
      deeper('What does the research say?', `
        <p>Researchers at the University of Oxford (Petrov et al., 2023, <i>"Language Model Tokenizers Introduce Unfairness Between Languages"</i>) compared the same texts translated into many languages and found that some languages needed <b>up to 15 times</b> more tokens than English for the same content.</p>
        <p>Beyond cost, there\'s quality: when a word is shattered into byte-fragments, the model has to work harder to "reassemble" its meaning, and languages with less training data already start at a disadvantage. Fairer tokenizers are an active area of research for multilingual AI.</p>`),
      quiz({
        q: 'Why does Hindi text usually need more tokens than the same English text?',
        options: [
          ['Hindi sentences contain more ideas', false, 'The meaning is the same; it\'s a translation.'],
          ['The tokenizer\'s vocabulary was learned mostly from English text, so Hindi words weren\'t merged into whole tokens', true, 'Yes. BPE merges whatever is frequent in the training data. Less Hindi data means fewer Hindi merges, so more, smaller tokens.'],
          ['Computers can\'t store Devanagari script', false, 'They can: Unicode covers it. Each character just takes 3 bytes in UTF-8, and the tokenizer has few merges for them.'],
        ],
      }),
      keyIdea('<p>Tokenization isn\'t neutral. <b>Design decisions about data shape who AI works best for.</b> For a global technology, that\'s an important fairness issue, and a direct link between AI and the world\'s languages.</p>'),
    ],
  }));
  paintAll();
}
