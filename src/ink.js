// Hand-inked primitives. Every irregularity is seeded by position, so a shape is
// always drawn the same way. Only outlines wander; centres and hit areas are exact.
export const C = { black: '#000000', ivory: '#EDE9DF', red: '#CB5748', blue: '#397FB5', gold: '#D3B65E' };

function rng(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (n) => Math.round(n * 100) / 100;

function smooth(p, closed = true) {
  const n = p.length, at = (i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return closed ? d + 'Z' : d;
}

export function disc(x, y, r, seed, wobble = 0.028) {
  const q = rng(seed), n = 11, turn = q() * 6.28;
  const sx = 1 + (q() - 0.5) * 0.035, sy = 1 + (q() - 0.5) * 0.035;
  return smooth(Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2, k = r * (1 + (q() - 0.5) * 2 * wobble);
    return [x + Math.cos(a) * k * sx, y + Math.sin(a) * k * sy];
  }));
}
/** A ring with the uneven line weight of a pen: two outlines that wander apart. */
export const ring = (x, y, r, w, seed) =>
  disc(x, y, r + w / 2, seed, 0.022) + disc(x + w * 0.08, y - w * 0.06, r - w / 2, seed + 'i', 0.026);

export function square(x, y, s, seed, wobble = 0.03) {
  const q = rng(seed), h = s / 2, j = () => (q() - 0.5) * 2 * wobble * s;
  const c = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([a, b]) => [x + a + j(), y + b + j()]);
  return c.map((p, i) => {
    const z = c[(i + 1) % 4], m = [(p[0] + z[0]) / 2 + j() * 0.7, (p[1] + z[1]) / 2 + j() * 0.7];
    return `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}Q${f(m[0])} ${f(m[1])} ${f(z[0])} ${f(z[1])}`;
  }).join('') + 'Z';
}

/** A filled stroke whose weight and course drift slightly. */
export function line(x1, y1, x2, y2, w, seed, drift = 0.9) {
  const q = rng(seed), L = Math.hypot(x2 - x1, y2 - y1), n = Math.max(2, Math.round(L / 38));
  const nx = -(y2 - y1) / L, ny = (x2 - x1) / L, up = [], dn = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, end = i === 0 || i === n, o = end ? 0 : (q() - 0.5) * 2 * drift;
    const k = (w / 2) * (end ? 0.55 + q() * 0.3 : 0.75 + q() * 0.5);
    const x = x1 + (x2 - x1) * t + nx * o, y = y1 + (y2 - y1) * t + ny * o;
    up.push([x + nx * k, y + ny * k]); dn.unshift([x - nx * k, y - ny * k]);
  }
  return smooth(up, false) + 'L' + smooth(dn, false).slice(1) + 'Z';
}
export const path = (d, fill, attrs = '') => `<path d="${d}" fill="${fill}" fill-rule="evenodd" ${attrs}/>`;
