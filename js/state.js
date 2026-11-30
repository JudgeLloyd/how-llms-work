// Global app state: the user's sentence, visited sections, cached data files, tokenizers.

const LS_KEY = 'itm-state-v1';
const saved = (() => { try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch { return {}; } })();

export const DEFAULT_SENTENCE = 'The cat sat on the';
export const SENTENCE_PRESETS = [
  'The cat sat on the',
  'The capital of France is',
  'Once upon a time, there was a little',
  'I love learning new languages because',
  'The Eiffel Tower is located in the city of',
  'unbelievably strawberry tokenization 12345',
];

export const state = {
  sentence: saved.sentence || DEFAULT_SENTENCE,
  visited: new Set(saved.visited || []),
};

const listeners = new Set();
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function persist() {
  localStorage.setItem(LS_KEY, JSON.stringify({ sentence: state.sentence, visited: [...state.visited] }));
}

export function setSentence(s) {
  s = (s || '').trim() || DEFAULT_SENTENCE;
  if (s === state.sentence) return;
  state.sentence = s;
  persist();
  listeners.forEach((fn) => fn('sentence'));
}

export function markVisited(id) {
  state.visited.add(id);
  persist();
}

/* ---------------------------------------------------------------- data */
const cache = new Map();
export function loadJSON(name) {
  if (!cache.has(name)) {
    cache.set(name, fetch(`data/${name}.json`).then((r) => {
      if (!r.ok) throw new Error(`Could not load data/${name}.json`);
      return r.json();
    }));
  }
  return cache.get(name);
}

export async function getExample(id) {
  const d = await loadJSON('examples');
  return d.examples.find((e) => e.id === id);
}

/* ---------------------------------------------------------------- tokenizers */
export const TOKENIZERS = {
  gpt2: { label: 'GPT-2 (2019)', file: 'tok-gpt2.js' },
  cl100k: { label: 'GPT-4 (2023)', file: 'tok-cl100k.js' },
  o200k: { label: 'GPT-4o (2024)', file: 'tok-o200k.js' },
};
const tokCache = new Map();
export function getTokenizer(key = 'gpt2') {
  if (!tokCache.has(key)) tokCache.set(key, import(`../lib/${TOKENIZERS[key].file}`));
  return tokCache.get(key);
}

/** Tokenize text → { ids, tokens } (token strings decoded one-by-one). */
export async function tokenize(text, key = 'gpt2') {
  const t = await getTokenizer(key);
  const ids = t.encode(text);
  return { ids, tokens: ids.map((id) => t.decode([id])), vocabularySize: t.vocabularySize };
}
