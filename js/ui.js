// Shared UI helpers and small reusable visual components.

/** Tiny hyperscript: h('div.card#id', {attrs}, ...children) */
export function h(tag, attrs, ...children) {
  const [, name = 'div', rest = ''] = tag.match(/^([a-z0-9-]*)(.*)$/i);
  const node = document.createElement(name || 'div');
  for (const part of rest.match(/[.#][^.#]+/g) || []) {
    if (part[0] === '.') node.classList.add(part.slice(1));
    else node.id = part.slice(1);
  }
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    children.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        if (sk.startsWith('--')) node.style.setProperty(sk, sv);
        else node.style[sk] = sv;
      }
    }
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') node.innerHTML = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k in node && typeof v !== 'string') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  appendAll(node, children);
  return node;
}

function appendAll(node, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** Parse an HTML string into a fragment (for prose with <b>, glossary terms, etc.) */
export function html(str) {
  const t = document.createElement('template');
  t.innerHTML = str.trim();
  return t.content;
}

export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : x === -Infinity ? '−∞' : '∞');
export const pct = (x, d = 1) => (x * 100).toFixed(d) + '%';

/** Show a whitespace-visible version of a token string. */
export function showTok(s) {
  return s.replace(/ /g, '·').replace(/\n/g, '↵').replace(/\t/g, '⇥') || '∅';
}

/* ---------------------------------------------------------------- badges */
export function badge(kind, extra) {
  const map = {
    real: ['REAL', 'Computed live or exported from a real model (GPT-2 / GPT tokenizers).'],
    illus: ['ILLUSTRATIVE', 'Simplified toy numbers chosen to teach the idea. The math is real, the values are made up.'],
    live: ['LIVE', 'Recomputes as you type.'],
  };
  const [label, tip] = map[kind];
  return h(`span.badge.${kind}`, { 'data-tip': extra || tip }, label);
}

/* ---------------------------------------------------------------- section scaffolding */
/**
 * section({ stage, title, lede, badges, children })
 * Returns the standard page wrapper used by every section.
 */
export function section({ meta, title, lede, badges = [], children = [] }) {
  return h('div.view-inner', { style: { '--c': `var(--stage-${meta.stage})`, '--c-soft': `var(--stage-${meta.stage}-soft)` } },
    h('header.sec-head',
      h('div.eyebrow', h('span.stage-dot'), meta.eyebrow),
      h('h1', title),
      lede && h('p.lede', html(lede)),
      badges.length ? h('div.badge-row', badges) : null,
    ),
    h('div.sec-body', children),
  );
}

export function card({ title, badges = [], cls = '', children = [], sub }) {
  return h(`section.card${cls ? '.' + cls.split(' ').join('.') : ''}`,
    title ? h('div.card-head', h('div', h('h3', title), sub ? h('p.card-sub', html(sub)) : null), h('div.badge-row', badges)) : null,
    children,
  );
}

/** Plain-English explanation + analogy side card */
export function explain(text, analogy) {
  return h('div.explain',
    h('div.explain-text', html(text)),
    analogy ? h('aside.analogy', h('div.analogy-label', '💡 Think of it like…'), h('p', html(analogy))) : null,
  );
}

export function deeper(title, content) {
  return h('details.deeper',
    h('summary', h('span', '🔬 Go deeper: '), title),
    h('div.deeper-body', typeof content === 'string' ? html(content) : content),
  );
}

/** "Try this" box. items: [{label, run}] */
export function tryThis(items, title = 'Try this') {
  return h('div.try-box',
    h('div.try-label', '🎯 ', title),
    h('div.chip-row', items.map((it) => h('button.chip', { onclick: it.run, type: 'button' }, it.label))),
  );
}

export function keyIdea(text) {
  return h('div.key-idea', h('span.key-icon', '★'), h('div', html(text)));
}

/* ---------------------------------------------------------------- colour helpers */
const TOKEN_COLORS = ['#cfe0fb', '#c9eef0', '#d4f3e2', '#fde5c8', '#f4d3ec', '#e1dcfb', '#fbe1d9', '#d9ecc8', '#ffe8a8', '#d6e6f2'];
export const tokenColor = (i) => TOKEN_COLORS[i % TOKEN_COLORS.length];

/** Diverging colour for a value in [-1, 1]: blue (neg) ← white → green (pos) */
export function divColor(v) {
  const t = clamp(v, -1, 1);
  const a = Math.abs(t);
  const [r, g, b] = t < 0 ? [31, 79, 181] : [34, 160, 110];
  const mix = (c) => Math.round(255 + (c - 255) * a);
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

/** Sequential colour for [0, 1]: white → teal → deep blue */
export function seqColor(v) {
  const t = clamp(v, 0, 1);
  const stops = [[255, 255, 255], [143, 208, 219], [42, 147, 168], [20, 58, 140]];
  const x = t * (stops.length - 1);
  const i = Math.min(Math.floor(x), stops.length - 2);
  const f = x - i;
  const c = stops[i].map((s, k) => Math.round(s + (stops[i + 1][k] - s) * f));
  return `rgb(${c.join(',')})`;
}
export const seqText = (v) => (v > 0.55 ? '#fff' : 'var(--text)');

/* ---------------------------------------------------------------- vector strip */
/** Render a vector as a strip of coloured cells. */
export function vectorStrip(values, { scale, cell = 14, height = 26, label, title } = {}) {
  const s = scale || Math.max(...values.map(Math.abs), 1e-6);
  return h('div.vec', { title: title || '' },
    label ? h('span.vec-label', label) : null,
    h('div.vec-cells', { style: { gridTemplateColumns: `repeat(${values.length}, ${cell}px)`, height: height + 'px' } },
      values.map((v, i) => h('span.vec-cell', {
        style: { background: divColor(v / s) },
        'data-tip': `dimension ${i}: <b>${fmt(v, 3)}</b>`,
      })),
    ),
  );
}

/* ---------------------------------------------------------------- bar chart */
/** Horizontal bar list. rows: [{label, value, color?, note?}] */
export function barList(rows, { max, format = (v) => pct(v), color = 'var(--c, var(--teal-500))', labelWidth = 120, mono = true } = {}) {
  const m = max ?? Math.max(...rows.map((r) => r.value), 1e-9);
  return h('div.barlist', { style: { '--lw': labelWidth + 'px' } },
    rows.map((r) => h('div.bar-row' + (r.highlight ? '.hl' : ''),
      h('span.bar-label' + (mono ? '.mono' : ''), r.label),
      h('span.bar-track', h('span.bar-fill', { style: { width: `${clamp(r.value / m, 0, 1) * 100}%`, background: r.color || color } })),
      h('span.bar-value', r.note ?? format(r.value)),
    )),
  );
}

/* ---------------------------------------------------------------- canvas heatmap */
export function canvasHeatmap(matrix, { cell = 6, color = divColor, scale, onHover } = {}) {
  const rows = matrix.length, cols = matrix[0].length;
  const s = scale || Math.max(...matrix.flat().map(Math.abs), 1e-9);
  const c = h('canvas.heat-canvas', { width: cols * cell, height: rows * cell });
  const ctx = c.getContext('2d');
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    ctx.fillStyle = color(matrix[r][k] / s);
    ctx.fillRect(k * cell, r * cell, cell, cell);
  }
  if (onHover) {
    c.addEventListener('mousemove', (e) => {
      const b = c.getBoundingClientRect();
      const k = Math.floor(((e.clientX - b.left) / b.width) * cols);
      const r = Math.floor(((e.clientY - b.top) / b.height) * rows);
      if (r >= 0 && r < rows && k >= 0 && k < cols) onHover(r, k, matrix[r][k], e);
    });
    c.addEventListener('mouseleave', () => onHover(null));
  }
  return c;
}

/* ---------------------------------------------------------------- stepper */
/** Generic step-through controller. steps: [{title, render(container)}] */
export function stepper(steps, { onChange } = {}) {
  let i = 0;
  const dots = h('div.steps-dots');
  const body = h('div.steps-body');
  const counter = h('span.steps-count');
  const prev = h('button.btn.sm', { type: 'button', onclick: () => go(i - 1) }, '← Back');
  const next = h('button.btn.sm.primary', { type: 'button', onclick: () => go(i + 1) }, 'Next step →');
  steps.forEach((s, k) => dots.append(h('button.step-dot', { type: 'button', onclick: () => go(k), title: s.title }, h('span', k + 1), h('em', s.title))));

  function go(k) {
    i = clamp(k, 0, steps.length - 1);
    [...dots.children].forEach((d, n) => { d.classList.toggle('active', n === i); d.classList.toggle('done', n < i); });
    body.replaceChildren();
    const inner = h('div.step-anim');
    steps[i].render(inner);
    body.append(inner);
    counter.textContent = `Step ${i + 1} of ${steps.length}`;
    prev.disabled = i === 0;
    next.disabled = i === steps.length - 1;
    onChange?.(i);
  }
  const root = h('div.stepper', dots, body, h('div.steps-nav', prev, counter, next));
  go(0);
  root.go = go;
  return root;
}

/* ---------------------------------------------------------------- token chips */
export function tokenChips(tokens, { ids, onHover, onClick, selected, showIds = false } = {}) {
  return h('div.tok-row', tokens.map((t, i) => h('span.tok' + (selected === i ? '.sel' : ''), {
    style: { background: tokenColor(i) },
    'data-tip': ids ? `token #${i}<br>ID <b>${ids[i]}</b><br>text: <b>"${escapeHtml(t)}"</b>` : null,
    onmouseenter: onHover ? () => onHover(i) : null,
    onmouseleave: onHover ? () => onHover(null) : null,
    onclick: onClick ? () => onClick(i) : null,
    tabindex: onClick ? 0 : null,
  }, h('span.tok-text', showTok(t)), showIds && ids ? h('span.tok-id', ids[i]) : null)));
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------------------------------------------------------------- math helpers */
export const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
export function softmax(xs, temp = 1) {
  const m = Math.max(...xs.filter(Number.isFinite));
  const ex = xs.map((x) => (Number.isFinite(x) ? Math.exp((x - m) / temp) : 0));
  const s = ex.reduce((a, b) => a + b, 0);
  return ex.map((e) => e / s);
}
export const matVec = (M, v) => M.map((row) => dot(row, v));
