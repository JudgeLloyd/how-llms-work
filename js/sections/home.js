import { h, html } from '../ui.js';
import { logoSVG } from '../logo.js';
import { state, setSentence, SENTENCE_PRESETS } from '../state.js';
import { STAGES, OPEN_SECTIONS } from '../sections.js';

export function render(root) {
  const firstOf = (n) => OPEN_SECTIONS.find((s) => s.stage === n)?.id;
  const input = h('input.text-input', { value: state.sentence, maxlength: 140, 'aria-label': 'Your sentence', placeholder: 'Type a sentence for the model to read…' });
  const start = () => { setSentence(input.value); location.hash = 'overview'; };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') start(); });

  root.append(h('div.view-inner', { style: { '--c': 'var(--teal-500)', '--c-soft': 'var(--teal-100)' } },
    h('section.hero',
      logoSVG({ onStage: (n) => { location.hash = firstOf(n) || 'coming-next'; } }),
      h('div.logo-caption', h('span', '1 · Reads'), h('span', '2 · Thinks'), h('span', '3 · Writes'), h('span', '4 · Learns')),
      h('h1', 'How does an ', h('span.grad', 'AI language model'), ' actually work?'),
      h('p.lede', html(`ChatGPT, Claude, and Gemini all do one thing over and over: <b>predict the next piece of text</b>. Follow a sentence of your own as it's read, turned into numbers, processed by layers of a neural network, and turned back into words. Every step is interactive, and most of it uses <b>real data from a real model</b>.`)),
      h('div.hero-input', input, h('button.btn.primary.lg', { onclick: start }, 'Start →')),
      h('p.hero-hint', 'Press Enter, or pick one: '),
      h('div.chip-row', { style: { justifyContent: 'center' } },
        SENTENCE_PRESETS.slice(0, 4).map((p) => h('button.chip', { onclick: () => { input.value = p; input.focus(); } }, p))),
    ),
    h('div.stage-cards', STAGES.map((st) => {
      const id = firstOf(st.n);
      const open = OPEN_SECTIONS.some((s) => s.stage === st.n && s.module !== 'comingNext');
      return h('a.stage-card', { href: `#${id || 'coming-next'}`, style: { '--c': `var(--stage-${st.n})` } },
        !open ? h('span.soon', 'FINAL DRAFT') : null,
        h('div.n', `Stage ${st.n}`),
        h('h3', st.name),
        h('p', {
          1: 'How text becomes tokens, token IDs, and meaning-filled vectors. Includes the "token tax" on non-English languages.',
          2: 'Attention, multi-head attention, MLPs and the residual stream, shown with real GPT-2 internals.',
          3: 'How scores become probabilities, how temperature works, and how text is generated one token at a time.',
          4: 'How models are trained, turned into chatbots, and why they sometimes confidently make things up.',
        }[st.n]),
      );
    })),
    h('p.center.muted.small', { style: { marginTop: '28px' } },
      'Tip: use ← → arrow keys to move between sections. Dotted-underlined words have definitions (hover them, or open the glossary with Aa).'),
  ));
}
