// The home page: a nautical chart in ink with the route in red pen. Land is buff and shallow water is blue, as on real
// charts. The small circles round an island are its twenty lanterns, so the chart is also the progress report.
import { ISLANDS, UNSURVEYED } from './words.js';
import { isLit, litOn } from './rules.js';
import { esc } from './dom.js';

const rand = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const LAYOUT = {
  tall: { w: 400, h: 1010, r: 56, at: [[108, 104], [290, 176], [112, 290], [288, 372], [110, 480], [290, 566], [108, 668], [286, 760]], far: { box: [40, 872, 320, 96], cols: 4 }, rose: [338, 62, 30] },
  wide: { w: 900, h: 700, r: 72, at: [[136, 128], [386, 112], [640, 138], [768, 338], [520, 330], [266, 340], [128, 548], [382, 566]], far: { box: [560, 500, 300, 160], cols: 3 }, rose: [818, 94, 44] },
};
const ICONS = { // the landmark of each island, as on the 3D sea
  education: 'M-13 8h26M-11 5h22M-9 5V-4M-3 5V-4M3 5V-4M9 5V-4M-12 -4h24L0 -13z', environment: 'M-7 9V4M-13 4h12L-7 -5zM-11.5 -1h9L-7 -9zM8 9V-8M8 -8l0 -6M8 -8l5 3.4M8 -8l-5 3.4', technology: 'M-12 8a7.5 7.5 0 0 1 15 0zM9 8V-13M6 8l3 -10 3 10M4.5 -11.5a6 6 0 0 0 0 -4M13.5 -11.5a6 6 0 0 1 0 -4', work: 'M-13 8V0l6 -4v4l6 -4v4l6 -4v12zM8.5 8V-13h4V8M-9 4h2M-3 4h2',
  health: 'M-12 8V-2h7V-10h10V-2h7V8zM0 -7.5v5M-2.5 -5h5M-3 8V3h6v5', cities: 'M-12 8V-3h6V8M-6 8V-11h7V8M1 8V-6h6V8M7 8V0h5V8M-3.5 -7h2M-3.5 -3h2M-3.5 1h2M3 -2h2M3 2h2', travel: 'M-3 8c1 -6 1 -9 3 -14M0 -6c-4 -3 -9 -2 -11 2M0 -6c-5 0 -8 4 -7 8M0 -6c4 -4 10 -2 11 2M0 -6c4 0 7 4 6 8M-11 8h22', media: 'M0 8V-13M-3 8L0 -5l3 13M-5 -9a4 4 0 1 0 10 0a4 4 0 1 0 -10 0M-9 -5a10 10 0 0 1 0 -8M9 -5a10 10 0 0 0 0 -8',
};
function blobPoints(cx, cy, r, seed, n = 11) { return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = r * (0.88 + rand(seed + i * 1.7) * 0.24); return [cx + Math.cos(a) * k * 1.14, cy + Math.sin(a) * k * 0.86]; }); }
function smooth(p) { const n = p.length, f = v => v.toFixed(1); let d = `M${f(p[0][0])} ${f(p[0][1])}`; for (let i = 0; i < n; i++) { const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n], e = p[(i + 2) % n]; d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`; } return d + 'Z'; }
const scaled = (p, cx, cy, k) => p.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
function frame(w, h) { // the black and white scale round the edge of a chart
  const bars = (len, x, y, down) => { const n = Math.round(len / 40), s = len / n; let o = ''; for (let i = 0; i < n; i++) if (i % 2) o += down ? `<rect x="${x}" y="${y + i * s}" width="4" height="${s}"/>` : `<rect x="${x + i * s}" y="${y}" width="${s}" height="4"/>`; return o; };
  return `<g class="frame"><rect x="6" y="6" width="${w - 12}" height="${h - 12}"/><rect x="10" y="10" width="${w - 20}" height="${h - 20}"/><rect x="15" y="15" width="${w - 30}" height="${h - 30}"/><g class="bars">${bars(w - 20, 10, 6)}${bars(w - 20, 10, h - 10)}${bars(h - 20, 6, 10, 1)}${bars(h - 20, w - 10, 10, 1)}</g></g>`;
}
function rose([x, y, r], w, h) {
  let lines = '', star = ''; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; lines += `M${x} ${y}L${(x + Math.cos(a) * 1300).toFixed(0)} ${(y + Math.sin(a) * 1300).toFixed(0)}`; }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, k = i % 2 ? r * 0.62 : r, s = r * 0.17, q = (d, m) => `${(x + Math.cos(a + d) * m).toFixed(1)} ${(y + Math.sin(a + d) * m).toFixed(1)}`; star += `<path class="${i % 2 ? 'half' : ''}" d="M${x} ${y}L${q(-0.6, s)}L${q(0, k)}Z"/><path class="dark" d="M${x} ${y}L${q(0.6, s)}L${q(0, k)}Z"/>`; }
  return `<path class="rhumbs" d="${lines}"/><g class="rose"><circle cx="${x}" cy="${y}" r="${r * 0.72}"/>${star}<text x="${x}" y="${y - r - 5}">N</text></g>`;
}
const boat = (x, y) => `<g class="ship" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><path class="waves" d="M-16 13.5q4 -2.2 8 0t8 0 8 0 8 0M-10.5 17q3.5 -1.8 7 0t7 0 7 0" fill="none" stroke="#19212b" stroke-width="1.05" stroke-linecap="round" opacity="0.38"/><path class="hull" d="M-13 3h26l-5 8h-16z"/><path class="mast" d="M0 3V-19"/><path class="cloth" d="M-9 -17h18l1.5 16h-21z"/><path class="mark" d="M-5 -10l3.4 5.4L5 -14"/></g>`;

function badge(x, y, { beacon, stars }, wide) {
  const bh = wide ? 20 : 18;
  const bw = beacon && stars ? (wide ? (stars >= 10 ? 58 : 52) : (stars >= 10 ? 52 : 46))
    : beacon ? (wide ? 26 : 23)
      : (wide ? (stars >= 10 ? 44 : 38) : (stars >= 10 ? 38 : 34));
  const lx = stars ? -bw / 2 + (wide ? 11.5 : 10) : 0;
  const tx = beacon ? (wide ? 8.5 : 7.5) : 0;
  const lighthouse = beacon
    ? `<path class="badge-glow" d="M${lx.toFixed(1)} -5.2l2.3 2.4-2.3 2.4-2.3-2.4z" fill="#f5b530" stroke="none"/><path class="badge-beacon" d="M${(lx - 2.5).toFixed(1)} 5.2L${(lx - 1.4).toFixed(1)} -1.5h2.8L${(lx + 2.5).toFixed(1)} 5.2zM${(lx - 2.3).toFixed(1)} -1.5h4.6M${(lx - 1.3).toFixed(1)} -4.3h2.6M${(lx - 5).toFixed(1)} -2.8h1.5M${(lx + 3.5).toFixed(1)} -2.8h1.5" fill="none" stroke="#3b2400" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/>`
    : '';
  const starText = stars
    ? `<text class="badge-text" x="${tx.toFixed(1)}" y="${wide ? 4.1 : 3.6}" font-size="${wide ? 11.5 : 10.2}" font-family="var(--sans)" font-weight="700" text-anchor="middle"><tspan class="badge-star" fill="#b87800">★</tspan>${stars}</text>`
    : '';
  return `<g class="island-badge${beacon ? ' is-beacon' : ''}${stars ? ' has-stars' : ''}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" aria-hidden="true"><rect class="badge-pill" x="${(-bw / 2).toFixed(1)}" y="${(-bh / 2).toFixed(1)}" width="${bw}" height="${bh}" rx="${(bh / 2).toFixed(1)}" fill="${beacon ? '#ffe07d' : '#fff6d6'}" stroke="${beacon ? '#9e6500' : '#c98a00'}" stroke-width="1.15"/>${lighthouse}${starText}</g>`;
}

export function drawChart(host, save, { wide, here, due, onOpen }) {
  const L = LAYOUT[wide ? 'wide' : 'tall'], { w, h, r } = L, seeds = ISLANDS.map((_, i) => 3 + i * 9.3);
  const cove = save && save.cove, hereIdx = Math.max(0, ISLANDS.findIndex(i => i.id === here)), lits = ISLANDS.map(isle => litOn(save, isle));
  let water = '', land = '', deep = '', nextHalo = '', taken = L.at.map(([x, y]) => [x, y, r * 1.75]);
  ISLANDS.forEach((isle, i) => {
    const [x, y] = L.at[i], p = blobPoints(x, y, r, seeds[i]), lit = lits[i], ring = blobPoints(x, y, r * 1.2, seeds[i], 11), path = [];
    const beacon = !!(cove && cove.beacons && cove.beacons[isle.id]);
    const starList = cove && cove.stars && cove.stars[isle.id];
    const stars = Array.isArray(starList) ? starList.length : Number(starList?.length) || 0;
    deep += `<path class="shoal-2" d="${smooth(scaled(p, x, y, 1.62))}"/>`; water += `<path class="shoal-1" d="${smooth(scaled(p, x, y, 1.34))}"/>`;
    if (i === hereIdx) nextHalo = `<path class="chart-next" d="${smooth(scaled(p, x, y, 1.44))}" fill="none" stroke="#f5b530" stroke-width="2.6" stroke-dasharray="6 4" stroke-linecap="round" opacity="0.82" pointer-events="none" aria-hidden="true"/>`;
    for (let k = 0; k < 20; k++) { const a = (k / 20) * 11, j = Math.floor(a), t = a - j, A = ring[j % 11], B = ring[(j + 1) % 11]; path.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); }
    let badgeSvg = '';
    if (beacon || stars > 0) {
      const by = Math.max(...path.map(pt => pt[1])) + (wide ? 18 : 16);
      badgeSvg = badge(x, by, { beacon, stars }, wide);
      taken.push([x, by, 28]);
    }
    const words = isle.name.split(' '), lines = isle.name.length > 13 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [isle.name], size = wide ? 19 : isle.name.length > 10 ? 15 : 16.5;
    const aria = `${esc(isle.name)}: ${lit} of 20 lanterns lit${stars ? `, ${stars} of 12 cove stars` : ''}${beacon ? ', beacon lit' : ''}`;
    land += `<g class="isle${lit === 20 ? ' is-done' : ''}${i === hereIdx ? ' is-here' : ''}" role="button" tabindex="0" data-isle="${isle.id}" aria-label="${aria}"><path class="hit" d="${smooth(scaled(p, x, y, 1.34))}"/><path class="land" d="${smooth(p)}"/><path class="hill" d="${smooth(scaled(p, x, y, 0.8))}"/>
      <path class="icon" transform="translate(${x} ${y - (lines.length > 1 ? 15 : 10)}) scale(${wide ? 1.35 : 1.1})" d="${ICONS[isle.id]}"/>${lines.map((t, n) => `<text x="${x}" y="${y + (lines.length > 1 ? 14 : 20) + n * size * 1.08}" font-size="${size}">${esc(t)}</text>`).join('')}
      <g class="lamps">${path.map(([a, b], k) => `<circle class="${isLit(save, isle.items[k].id) ? 'is-lit' : ''}" cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="${wide ? 4.4 : 3.7}"/>`).join('')}</g>${badgeSvg}</g>`;
  });
  // the red route touches the edge of each island; legs between islands with lit lanterns shine gold
  let route = '', routeLit = '';
  for (let i = 0; i < 7; i++) {
    const [a, b] = L.at[i], [c, d] = L.at[i + 1], len = Math.hypot(c - a, d - b), ux = (c - a) / len, uy = (d - b) / len, m = r * 1.44, side = i % 2 ? 1 : -1;
    const seg = `M${(a + ux * m).toFixed(1)} ${(b + uy * m).toFixed(1)}Q${((a + c) / 2 - uy * 12 * side).toFixed(1)} ${((b + d) / 2 + ux * 12 * side).toFixed(1)} ${(c - ux * m).toFixed(1)} ${(d - uy * m).toFixed(1)}`;
    route += seg;
    if (lits[i] > 0 && lits[i + 1] > 0) routeLit += seg;
  }
  const [bx, by] = L.at[hereIdx], sx = wide ? bx + r * 0.75 : hereIdx % 2 ? bx - r * 1.5 : bx + r * 1.42, sy = wide ? by + r * 1.3 : by + r * 1.16;
  taken.push([sx, sy, 28]);
  // seven islands that are not open yet
  const [fx, fy, fw, fh] = L.far.box, cols = L.far.cols, rows = Math.ceil(8 / cols); let far = '';
  UNSURVEYED.forEach((_, i) => { const x = fx + ((i % cols) + 0.5 + (Math.floor(i / cols) % 2) * 0.32) * (fw / (cols + 0.3)), y = fy + (Math.floor(i / cols) + 0.5) * (fh / rows); far += `<path d="${smooth(blobPoints(x, y, wide ? 19 : 17, 90 + i * 4, 8))}"/>`; taken.push([x, y, 34]); });
  for (let x = fx; x <= fx + fw; x += 28) taken.push([x, fy + fh + (wide ? 0 : 10), 26]); let depths = ''; for (let i = 0, n = 0; i < 400 && n < (wide ? 34 : 26); i++) { const x = 30 + rand(i * 3.1) * (w - 60), y = 34 + rand(i * 5.7 + 2) * (h - 62); if (taken.some(([a, b, q]) => Math.hypot((x - a) / 1.12, y - b) < q) || Math.hypot(x - L.rose[0], y - L.rose[1]) < L.rose[2] * 1.7) continue; taken.push([x, y, 30]); depths += `<text x="${x.toFixed(0)}" y="${y.toFixed(0)}">${8 + Math.floor(rand(i) * 60)}</text>`; n++; }
  host.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="group" aria-label="Chart of the eight islands"><clipPath id="inside"><rect x="15" y="15" width="${w - 30}" height="${h - 30}"/></clipPath><g clip-path="url(#inside)">${rose(L.rose, w, h)}<g class="water" aria-hidden="true">${deep}${water}</g><g class="depths" aria-hidden="true">${depths}</g><g class="far" aria-hidden="true">${far}<text x="${fx + fw / 2}" y="${fy + fh + (wide ? 4 : 14)}">Seven more islands, not surveyed yet</text></g><path class="route" d="${route}" aria-hidden="true"/>${routeLit ? `<path class="route-lit" d="${routeLit}" fill="none" stroke="#f5b530" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"/>` : ''}${nextHalo}${land}<g aria-hidden="true">${boat(sx, sy)}</g></g>${frame(w, h)}</svg>`;
  host.querySelectorAll('.isle').forEach(g => { const open = () => onOpen(ISLANDS.find(i => i.id === g.dataset.isle)); g.addEventListener('click', open); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }); });
}
