import { h, section, keyIdea } from '../ui.js';

const TEASERS = [
  ['How it learned', 'Pretraining on huge amounts of text: guess the next token, measure the error (the "loss"), nudge 124 million numbers, repeat billions of times.'],
  ['Gradient descent playground', 'Roll a ball down a "loss landscape" and tune the learning rate yourself. Too small and it crawls; too big and it bounces out.'],
  ['From model to chatbot', 'Instruction tuning and RLHF: how a raw text predictor (like the GPT-2 you just used) becomes a helpful assistant.'],
  ['Hallucinations & limits', 'Why fluent doesn\'t mean true, plus bias and the uneven quality of AI across the world\'s languages.'],
];

export async function render(root, meta) {
  root.append(section({
    meta,
    title: 'Coming next: how the model learned',
    lede: 'You\'ve now followed text all the way through an LLM: reading, processing and writing. The last stage, arriving in the <b>final draft</b>, answers the biggest question: where did all those numbers come from?',
    children: [
      h('div.teaser-grid', TEASERS.map(([t, d]) => h('div.teaser', { style: { borderColor: 'var(--stage-4)' } },
        h('h3', h('span', { style: { color: 'var(--stage-4)' } }, 'Stage 4'), t, h('span.soon', 'FINAL DRAFT')),
        h('p.small', { style: { margin: 0, color: 'var(--text-2)' } }, d)))),
      keyIdea('<p><b>Recap so far:</b> text → characters → tokens → IDs → embeddings + positions → 12 × (attention + MLP) → logits → probabilities → sampling → one new token → repeat. Use the sidebar to revisit any step, or change the sentence with ✎ and run through it again.</p>'),
    ],
  }));
}
