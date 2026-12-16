// Cover composition: a field of circles, interrupted by two travelling squares.
import { C, disc, line, path, ring, square } from './ink.js';
const W = 9, H = 10, U = 100;
const red = (c, r) => (c * 7 + r * 5 + c * r * 3) % 11 < 4 && !(c === 0 && r === 0);
export function cover() {
  const el = document.createElement('div'); el.className = 'cover'; el.setAttribute('aria-hidden', 'true');
  let h = '';
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const x = c * U + 50, y = r * U + 50, k = `cv${c}.${r}`;
    h += red(c, r) ? `<g id="${k}">${path(ring(x, y, 25, 3, k), C.red)}<g class="served">${path(disc(x, y, 26.3, k), C.red)}</g></g>` : path(disc(x, y, 25, k), C.ivory);
  }
  const body = (x, y, p) => path(square(x, y, 50, 'cb' + p), C.black) + [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b], i) => path(line(x + a * 20, y + b * 20, x + a * 32, y + b * 32, 4, p + i), C[p])).join('')
    + path(square(x, y, 42, 'cs' + p, .022) + (p === 'gold' ? square(x, y, 16, 'ct' + p) : ''), C[p]);
  el.innerHTML = `<svg viewBox="0 0 ${W * U} ${H * U}" preserveAspectRatio="xMidYMid slice">${h}<g class="walker blue">${body(0, 0, 'blue')}</g><g class="walker gold">${body(0, 0, 'gold')}</g></svg>`;
  // A fixed itinerary, so the cover is the same for everyone.
  const at = { blue: [4, 5], gold: [6, 3] }, steps = [[1, 0], [0, 1], [-1, 0], [0, 1], [1, 0], [0, -1], [-1, 0], [0, -1]];
  const paint = () => {
    el.querySelectorAll('.on').forEach((n) => n.classList.remove('on'));
    for (const p of ['blue', 'gold']) {
      const [c, r] = at[p]; el.querySelector('.walker.' + p).style.transform = `translate(${c * U}px, ${r * U}px)`;
      for (const [a, b] of [[c - 1, r - 1], [c, r - 1], [c - 1, r], [c, r]]) el.querySelector(`[id="cv${a}.${b}"]`)?.classList.add('on');
    }
  };
  paint(); let i = 0;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const t = setInterval(() => {
      if (i && !el.isConnected) return clearInterval(t);
      const p = i % 2 ? 'gold' : 'blue', s = steps[(i >> 1) % 8], k = p === 'gold' ? -1 : 1;
      at[p] = [at[p][0] + s[0] * k, at[p][1] + s[1] * k]; i++; paint();
    }, 2200);
  }
  return el;
}
