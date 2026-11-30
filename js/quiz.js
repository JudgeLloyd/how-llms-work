import { h } from './ui.js';

/** quiz({ q, options: [[text, correct, feedback], ...] }) */
export function quiz({ q, options }) {
  const fb = h('div.fb');
  const opts = h('div.opts', options.map(([text, ok, why]) => h('button.opt', {
    type: 'button',
    onclick: (e) => {
      opts.querySelectorAll('.opt').forEach((o) => o.classList.remove('right', 'wrong'));
      e.currentTarget.classList.add(ok ? 'right' : 'wrong');
      fb.replaceChildren(h('b', ok ? '✓ Correct. ' : '✗ Not quite. '), why);
    },
  }, text)));
  return h('div.quiz', h('h4', '🧠 Check yourself: ', q), opts, fb);
}
