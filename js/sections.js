// The table of contents. Order here = order in the app.
// stage: 0 = intro, 1 = Reading, 2 = Processing, 3 = Writing, 4 = Learning & limits
// locked: true → planned for the final draft (shown greyed in the sidebar)

export const STAGES = [
  { n: 1, name: 'Reading', short: 'Reads', blurb: 'Text → tokens → numbers' },
  { n: 2, name: 'Processing', short: 'Thinks', blurb: 'Attention & layers' },
  { n: 3, name: 'Writing', short: 'Writes', blurb: 'Probabilities → words' },
  { n: 4, name: 'Learning & Limits', short: 'Learns', blurb: 'Training & limitations' },
];

export const SECTIONS = [
  { id: 'home', stage: 0, title: 'Welcome', module: 'home' },
  { id: 'overview', stage: 0, title: 'The big picture', module: 'overview' },

  { id: 'characters', stage: 1, title: 'Text is just characters', module: 'characters' },
  { id: 'tokens', stage: 1, title: 'Tokenization', module: 'tokens', star: true },
  { id: 'bpe', stage: 1, title: 'How tokenizers are built (BPE)', module: 'bpe' },
  { id: 'token-tax', stage: 1, title: 'Global languages: the token tax', module: 'tokenTax', star: true },
  { id: 'token-ids', stage: 1, title: 'Token IDs & the vocabulary', module: 'tokenIds' },
  { id: 'embeddings', stage: 1, title: 'Embeddings: meaning as numbers', module: 'embeddings', star: true },
  { id: 'positions', stage: 1, title: 'Word order (positions)', module: 'positions' },

  { id: 'transformer', stage: 2, title: 'Inside a Transformer block', module: 'transformer' },
  { id: 'attention', stage: 2, title: 'Self-attention, step by step', module: 'attention', star: true },
  { id: 'attention-map', stage: 2, title: 'Attention explorer (real GPT-2)', module: 'attentionMap', star: true },
  { id: 'heads', stage: 2, title: 'Multi-head attention', module: 'heads' },
  { id: 'mlp', stage: 2, title: 'Feed-forward (MLP) layers', module: 'mlp' },
  { id: 'residual', stage: 2, title: 'Residual stream & LayerNorm', module: 'residual' },
  { id: 'logit-lens', stage: 2, title: 'Layer by layer: the logit lens', module: 'logitLens', star: true },

  { id: 'logits', stage: 3, title: 'Logits → probabilities', module: 'logits', star: true },
  { id: 'sampling', stage: 3, title: 'Sampling & temperature', module: 'sampling', star: true },
  { id: 'generation', stage: 3, title: 'The generation loop', module: 'generation', star: true },
  { id: 'context', stage: 3, title: 'Context window & KV cache', module: 'context' },

  { id: 'coming-next', stage: 4, title: 'Coming next: how it learned', module: 'comingNext' },
  { id: 'training', stage: 4, title: 'How it learned (training)', locked: true },
  { id: 'gradient', stage: 4, title: 'Gradient descent playground', locked: true },
  { id: 'rlhf', stage: 4, title: 'From model to chatbot (RLHF)', locked: true },
  { id: 'limits', stage: 4, title: 'Hallucinations & limits', locked: true },
];

export const OPEN_SECTIONS = SECTIONS.filter((s) => !s.locked);

export function sectionMeta(id) {
  const s = SECTIONS.find((x) => x.id === id);
  if (!s) return null;
  const inStage = OPEN_SECTIONS.filter((x) => x.stage === s.stage);
  const stage = STAGES.find((x) => x.n === s.stage);
  const k = inStage.indexOf(s) + 1;
  return {
    ...s,
    eyebrow: stage ? `Stage ${stage.n} · ${stage.name} · ${k} of ${inStage.length}` : 'Introduction',
  };
}
