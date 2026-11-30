// App shell: routing, navigation, progress, glossary, tooltips, sentence dialog.
import { SECTIONS, OPEN_SECTIONS, STAGES, sectionMeta } from './sections.js';
import { state, setSentence, markVisited, onChange, SENTENCE_PRESETS } from './state.js';
import { GLOSSARY } from './glossary.js';
import { h, escapeHtml } from './ui.js';

const $ = (s) => document.querySelector(s);
const view = $('#view');
let cleanup = null;
let currentId = null;

/* ---------------------------------------------------------------- sidebar + stage nav */
function buildSidebar() {
  const side = $('#sidebar');
  side.replaceChildren();
  const groups = [{ n: 0, name: 'Start here' }, ...STAGES];
  for (const g of groups) {
    const items = SECTIONS.filter((s) => s.stage === g.n);
    const locked = items.every((s) => s.locked || s.module === 'comingNext');
    side.append(h('div.side-group', { style: { '--c': g.n ? `var(--stage-${g.n})` : 'var(--text-3)' } },
      h('h4', g.n ? `${g.n} · ${g.name}` : g.name, locked && g.n ? h('span.tag', 'FINAL DRAFT') : null),
      items.map((s) => h(`a.side-link${s.locked ? '.locked' : ''}`, {
        href: `#${s.id}`, dataset: { id: s.id }, 'aria-disabled': s.locked ? 'true' : null,
      }, h('span.dot'), s.title, s.star ? h('span.star', { title: 'Key interactive' }, '★') : null)),
    ));
  }
}

function buildStageNav() {
  const nav = $('#stage-nav');
  nav.replaceChildren();
  STAGES.forEach((st, i) => {
    const first = OPEN_SECTIONS.find((s) => s.stage === st.n);
    const locked = !SECTIONS.some((s) => s.stage === st.n && !s.locked && s.module !== 'comingNext');
    if (i) nav.append(h('span.stage-arrow', '›'));
    nav.append(h(`a.stage-pill${locked ? '.locked' : ''}`, {
      href: `#${first?.id || 'home'}`, dataset: { stage: st.n },
      style: { '--c': `var(--stage-${st.n})`, '--c-soft': `var(--stage-${st.n}-soft)` },
      title: `${st.name}: ${st.blurb}`,
    }, h('span.num', st.n), h('span.label', st.name), locked ? h('span.lock.label', 'SOON') : null));
  });
}

function updateChrome(id) {
  const meta = sectionMeta(id);
  document.querySelectorAll('.side-link').forEach((a) => {
    a.classList.toggle('active', a.dataset.id === id);
    a.classList.toggle('visited', state.visited.has(a.dataset.id));
  });
  document.querySelectorAll('.stage-pill').forEach((p) => p.classList.toggle('active', +p.dataset.stage === meta.stage));

  const idx = OPEN_SECTIONS.findIndex((s) => s.id === id);
  $('#progress-fill').style.width = `${((idx + 1) / SECTIONS.length) * 100}%`;

  const prev = OPEN_SECTIONS[idx - 1];
  const next = OPEN_SECTIONS[idx + 1];
  const pager = $('#pager');
  pager.replaceChildren();
  if (id === 'home') return;
  pager.append(
    prev ? h('a.btn', { href: `#${prev.id}` }, '← ', prev.title) : h('span'),
    h('div.where', h('b', meta.eyebrow)),
    next ? h('a.btn.primary', { href: `#${next.id}` }, next.title, ' →') : h('span'),
  );
}

/* ---------------------------------------------------------------- router */
async function route() {
  let id = location.hash.slice(1) || 'home';
  let meta = sectionMeta(id);
  if (!meta || meta.locked) { id = 'home'; meta = sectionMeta('home'); }
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  currentId = id;
  markVisited(id);
  updateChrome(id);
  $('#sidebar').classList.remove('open');

  view.replaceChildren(h('div.loading', h('div.spinner'), 'Loading…'));
  try {
    const mod = await import(`./sections/${meta.module}.js`);
    if (currentId !== id) return; // user navigated away meanwhile
    const container = h('div');
    const result = await mod.render(container, meta);
    if (currentId !== id) { typeof result === 'function' && result(); return; }
    cleanup = typeof result === 'function' ? result : null;
    view.replaceChildren(container);
  } catch (err) {
    console.error(err);
    view.replaceChildren(h('div.view-inner', h('div.card.error-card',
      h('h3', 'Something went wrong loading this section'),
      h('pre', String(err && err.stack || err)),
    )));
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
  view.focus({ preventScroll: true });
}

/* ---------------------------------------------------------------- tooltips (data-tip and glossary terms) */
function initTooltips() {
  const tip = $('#tooltip');
  let anchor = null;
  const show = (el, x, y) => {
    let content = el.dataset.tip;
    if (el.classList.contains('term')) {
      const g = GLOSSARY[el.dataset.term];
      content = g ? `<b>${g[0]}</b><br>${escapeHtml(g[1])}` : content;
    }
    if (!content) return;
    tip.innerHTML = content;
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let left = x + 14, top = y + 16;
    if (left + r.width > innerWidth - 8) left = x - r.width - 14;
    if (top + r.height > innerHeight - 8) top = y - r.height - 12;
    tip.style.left = Math.max(8, left) + 'px';
    tip.style.top = Math.max(8, top) + 'px';
  };
  document.addEventListener('mousemove', (e) => {
    const el = e.target.closest?.('[data-tip], .term');
    if (el) { anchor = el; show(el, e.clientX, e.clientY); }
    else if (anchor) { anchor = null; tip.hidden = true; }
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest?.('[data-tip], .term');
    if (el) { const r = el.getBoundingClientRect(); show(el, r.left, r.bottom); }
  });
  document.addEventListener('focusout', () => { tip.hidden = true; });
  document.addEventListener('scroll', () => { tip.hidden = true; }, true);
}

/* ---------------------------------------------------------------- glossary drawer */
function initGlossary() {
  const drawer = $('#glossary');
  const list = $('#glossary-list');
  const search = $('#glossary-search');
  const entries = Object.entries(GLOSSARY).sort((a, b) => a[1][0].localeCompare(b[1][0]));
  const paint = (q = '') => {
    list.replaceChildren();
    q = q.toLowerCase();
    for (const [, [term, def]] of entries) {
      if (q && !(term + def).toLowerCase().includes(q)) continue;
      list.append(h('dt', term), h('dd', def));
    }
  };
  paint();
  search.addEventListener('input', () => paint(search.value));
  $('#btn-glossary').addEventListener('click', () => { drawer.hidden = !drawer.hidden; if (!drawer.hidden) search.focus(); });
  drawer.querySelector('[data-close]').addEventListener('click', () => { drawer.hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') drawer.hidden = true; });
  // Clicking a glossary term in prose opens the drawer filtered to it.
  document.addEventListener('click', (e) => {
    const t = e.target.closest('.term');
    if (!t) return;
    const g = GLOSSARY[t.dataset.term];
    if (!g) return;
    drawer.hidden = false;
    search.value = g[0];
    paint(g[0]);
  });
}

/* ---------------------------------------------------------------- sentence dialog */
export function openSentenceDialog() {
  const dlg = $('#sentence-dialog');
  const input = $('#sentence-input');
  input.value = state.sentence;
  const presets = $('#sentence-presets');
  presets.replaceChildren(...SENTENCE_PRESETS.map((p) => h('button.chip', { type: 'button', onclick: () => { input.value = p; input.focus(); } }, p)));
  dlg.showModal();
  input.select();
}
function initSentenceDialog() {
  const dlg = $('#sentence-dialog');
  $('#btn-sentence').addEventListener('click', openSentenceDialog);
  dlg.addEventListener('close', () => { if (dlg.returnValue === 'ok') setSentence($('#sentence-input').value); });
  onChange((what) => { if (what === 'sentence' && currentId && currentId !== 'home') route(); });
}

/* ---------------------------------------------------------------- keyboard nav */
function initKeys() {
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select, [contenteditable], dialog')) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const idx = OPEN_SECTIONS.findIndex((s) => s.id === currentId);
    if (e.key === 'ArrowRight' && OPEN_SECTIONS[idx + 1]) location.hash = OPEN_SECTIONS[idx + 1].id;
    if (e.key === 'ArrowLeft' && OPEN_SECTIONS[idx - 1]) location.hash = OPEN_SECTIONS[idx - 1].id;
  });
}

/* ---------------------------------------------------------------- boot */
buildSidebar();
buildStageNav();
initTooltips();
initGlossary();
initSentenceDialog();
initKeys();
$('#btn-menu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
window.addEventListener('hashchange', route);
route();
