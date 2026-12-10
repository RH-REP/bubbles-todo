// 泡の生まれる海の色を選ぶ：パステルの帯（L .85〜.94 / C .05〜.09）を総当たりし、
// 今ある 11 色に対する最小の OKLab 色差（正常＋色覚特性3型）を最大にする色
const cur = { today:'#fdc09e', plan:'#ffe8a4', gap:'#a6e1fe', hold:'#cec8ff', done:'#dfdeb5',
  p0:'#b8eef5', p1:'#f6c5c3', p2:'#d2f5ca', p3:'#e0c4e7', p4:'#adfde1', p5:'#f7cae2' };
const s2l = c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
const l2s = c => c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
const hex2lin = h => [1, 3, 5].map(i => s2l(parseInt(h.slice(i, i + 2), 16) / 255));
function lin2oklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
function oklch2lin(L, C, H) {
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
}
const CVD = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
};
const mul = (M, v) => M.map(r => Math.min(1, Math.max(0, r[0] * v[0] + r[1] * v[1] + r[2] * v[2])));
const dE = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
const curLin = Object.entries(cur).map(([k, h]) => [k, hex2lin(h)]);
function score(lin) {
  let min = 9, who = '';
  for (const [name, M] of Object.entries(CVD)) {
    const a = lin2oklab(mul(M, lin));
    for (const [k, c] of curLin) { const d = dE(a, lin2oklab(mul(M, c))); if (d < min) { min = d; who = name + ':' + k; } }
  }
  return [min, who];
}
// 今の 11 色どうしの最小（比べる目安）
let base = 9, bw = '';
for (const [name, M] of Object.entries(CVD)) for (let i = 0; i < curLin.length; i++) for (let j = i + 1; j < curLin.length; j++) {
  const d = dE(lin2oklab(mul(M, curLin[i][1])), lin2oklab(mul(M, curLin[j][1])));
  if (d < base) { base = d; bw = name + ':' + curLin[i][0] + '-' + curLin[j][0]; }
}
console.log('今の 11 色どうしの最小', base.toFixed(4), bw);
const out = [];
for (let L = 0.85; L <= 0.9401; L += 0.005) for (let C = 0.05; C <= 0.0901; C += 0.002) for (let H = 0; H < 360; H += 1) {
  const lin = oklch2lin(L, C, H);
  if (lin.some(v => v < 0 || v > 1)) continue;
  const hex = '#' + lin.map(v => Math.round(l2s(v) * 255).toString(16).padStart(2, '0')).join('');
  const [m, who] = score(hex2lin(hex));
  out.push({ L: L.toFixed(3), C: C.toFixed(3), H, hex, m, who });
}
out.sort((a, b) => b.m - a.m);
out.slice(0, 8).forEach(o => console.log(o.hex, 'L', o.L, 'C', o.C, 'H', o.H, 'min', o.m.toFixed(4), o.who));
