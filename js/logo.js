// Vector re-creation of the project logo. Each region is clickable and maps to a stage.
// dots + left panels = Reading, network = Processing, right panels + arrows = Writing, output boxes = Learning & limits

export function logoSVG({ onStage, animate = true } = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  let delay = 0;
  const d = () => (animate ? `animation-delay:${(delay += 0.035).toFixed(3)}s` : 'opacity:1');

  const dots = [[72, 212, 9], [120, 152, 11], [120, 212, 11], [120, 272, 11], [174, 142, 16], [174, 212, 16], [174, 282, 16]]
    .map(([x, y, r]) => `<circle class="piece" style="${d()}" cx="${x}" cy="${y}" r="${r}"/>`).join('');

  // left panels: perspective trapezoids, tallest at left
  const lp = [
    'M215 52 L292 70 L292 266 L215 266Z', 'M215 278 L292 278 L292 340 L215 362Z',
    'M306 76 L383 92 L383 240 L306 240Z', 'M306 252 L383 252 L383 316 L306 334Z',
    'M397 98 L474 116 L474 210 L397 210Z', 'M397 222 L474 222 L474 300 L397 318Z',
  ].map((p) => `<path class="piece" style="${d()}" d="${p}" rx="4"/>`).join('');

  const cols = [[515, [125, 183, 238, 292]], [610, [82, 150, 212, 275, 342]], [705, [125, 183, 238, 292]]];
  let lines = '';
  for (let c = 0; c < 2; c++) {
    for (const y1 of cols[c][1]) for (const y2 of cols[c + 1][1]) {
      lines += `<line x1="${cols[c][0]}" y1="${y1}" x2="${cols[c + 1][0]}" y2="${y2}" />`;
    }
  }
  const nodes = cols.flatMap(([x, ys]) => ys.map((y) => `<circle class="piece node" style="${d()}" cx="${x}" cy="${y}" r="17"/>`)).join('');

  const rp = [
    'M742 120 L815 104 L815 166 L742 172Z', 'M742 184 L815 178 L815 232 L742 236Z', 'M742 248 L815 246 L815 304 L742 318Z',
    'M830 100 L908 76 L908 158 L830 166Z', 'M830 178 L908 172 L908 232 L830 236Z', 'M830 248 L908 246 L908 330 L830 342Z',
  ].map((p) => `<path class="piece" style="${d()}" d="${p}"/>`).join('');

  const arrows = [
    'M930 118 L966 112 L962 98 L992 98 L974 124 L970 112 L936 132Z',
    'M930 194 L962 194 L962 182 L990 206 L962 228 L962 216 L930 216Z',
    'M930 278 L936 262 L970 290 L974 278 L992 308 L962 308 L966 294Z',
  ].map((p) => `<path class="piece" style="${d()}" d="${p}"/>`).join('');

  const boxes = [[1006, 54], [1006, 160], [1006, 268]]
    .map(([x, y]) => `<rect class="piece" style="${d()}" x="${x}" y="${y}" width="94" height="88" rx="4"/>`).join('');

  const svg = `
  <svg class="logo-svg" viewBox="40 30 1080 360" xmlns="${NS}" role="img" aria-label="Pipeline diagram: text dots flow into panels, a neural network, more panels and finally output boxes">
    <defs>
      <linearGradient id="lg-brand" gradientUnits="userSpaceOnUse" x1="60" y1="0" x2="1100" y2="0">
        <stop offset="0" stop-color="#173f9f"/>
        <stop offset=".35" stop-color="#2a74c9"/>
        <stop offset=".6" stop-color="#2a93a8"/>
        <stop offset="1" stop-color="#46c48f"/>
      </linearGradient>
      <filter id="lg-shadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#14306a" flood-opacity=".18"/></filter>
    </defs>
    <g fill="url(#lg-brand)" filter="url(#lg-shadow)">
      <g class="stage-hit" data-stage="1"><title>Stage 1 · Reading</title>${dots}${lp}</g>
      <g class="stage-hit" data-stage="2"><title>Stage 2 · Processing</title>
        <g stroke="#7b8aa3" stroke-width="2.2" stroke-opacity=".7" filter="none">${lines}</g>${nodes}</g>
      <g class="stage-hit" data-stage="3"><title>Stage 3 · Writing</title>${rp}${arrows}</g>
      <g class="stage-hit" data-stage="4"><title>Stage 4 · Learning &amp; limits</title>${boxes}</g>
    </g>
  </svg>`;
  const wrap = document.createElement('div');
  wrap.innerHTML = svg.trim();
  const el = wrap.firstChild;
  if (onStage) el.querySelectorAll('.stage-hit').forEach((g) => g.addEventListener('click', () => onStage(+g.dataset.stage)));
  return el;
}
