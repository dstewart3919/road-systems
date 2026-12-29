// The ground: a height map. "base" is the land as nature (and the Land brushes) left it.
// "H" is the same land after every route has been cut into it or banked up on it. Routes never edit base,
// so moving or deleting one always gives the hills back.
import { clamp, mix, ss, fbm, noise, ridge } from './util.js';
export const N = 1025, CELL = .6, HALF = (N - 1) * CELL / 2, NN = N * N;

/* ---------- landscapes. h(x, z) in metres; water: level of rivers, lakes and sea (null for none) ----------
   mats: near the shore, low ground, second low ground, steep ground, high ground, under the turf (names from layers.js) */
const riverX = (z) => 78 * Math.sin(z / 118 + .4) + 30 * Math.sin(z / 47 + 2) - 20;
const river = (x, z) => { const s = (78 / 118) * Math.cos(z / 118 + .4) + (30 / 47) * Math.cos(z / 47 + 2); return (x - riverX(z)) / Math.sqrt(1 + s * s); };
export const LANDS = [
  { id: 'valley', name: 'River valley', water: 0, trees: { pine: .55, leaf: .75, density: .62 }, grass: 1, haze: [.70, .79, .88], tint: [1, 1, 1],
    mats: ['soil', 'turf', 'meadow', 'rock', 'patchy', 'soil'],
    h(x, z) { const d = Math.abs(river(x, z)) + 5 * noise(x / 31, z / 31), wx = x + 26 * noise(x / 120, z / 120 + 9), wz = z + 26 * noise(x / 120 + 5, z / 120), hill = 7 + 33 * ridge(wx / 330 + .3, wz / 330 + .1, 5, .47) + 16 * fbm(wx / 170, wz / 170, 5, .48); const fl = 2.4 + 1.1 * fbm(x / 60, z / 60, 3), v = mix(fl, Math.max(fl, hill), ss(24, 175, d)); return mix(-3.6 - .6 * noise(x / 14, z / 14), v, ss(8, 21, d)); } },
  { id: 'mountain', name: 'Mountain gorge', water: 0, trees: { pine: 1, leaf: .08, density: .6 }, grass: .8, haze: [.72, .80, .90], tint: [.92, 1, .96],
    mats: ['soil', 'turf', 'needles', 'rock', 'rock', 'soil'], snow: 74,
    h(x, z) { const d = Math.abs(river(x * .9 + 30, z * .8 - 60)) + 7 * noise(x / 40, z / 40), wx = x + 34 * noise(x / 150, z / 150 + 3), wz = z + 34 * noise(x / 150 + 8, z / 150), m = 14 + 92 * Math.pow(ridge(wx / 420 + .7, wz / 420 + .2, 6, .5), 1.5) + 15 * fbm(wx / 120, wz / 120, 5, .5); return mix(mix(-4, 5, ss(6, 16, d)), Math.max(5, m), ss(13, 105, d)) + .5 * noise(x / 9, z / 9); } },
  { id: 'coast', name: 'Coast', water: 0, trees: { pine: .35, leaf: .3, density: .35 }, grass: 1.1, haze: [.74, .84, .92], tint: [1.03, 1, .92],
    mats: ['sand', 'turf', 'meadow', 'rock', 'turf', 'soil'], beach: 4.2,
    h(x, z) { const c = x + 70 + 58 * noise(z / 160 + .7, .3) + 20 * noise(z / 52, 4), head = ss(.05, .5, noise(z / 130 + 5.2, 1.7)), up = 6 + 24 * ridge(x / 300 + 4, z / 300, 5, .48) + 10 * fbm(x / 120, z / 120, 4); return c < 0 ? Math.max(-14, c * .075) : mix(c * .055, mix(up * ss(18, 150, c) + 2.4 + 1.6 * Math.max(0, noise(x / 19, z / 23)) * ss(20, 40, c) * ss(95, 50, c), Math.max(up, 13) * ss(0, 26, c), head), ss(6, 30, c)); } },
  { id: 'desert', name: 'Red desert', water: null, trees: { pine: 0, leaf: 0, cactus: 1, density: .2 }, grass: .12, haze: [.90, .78, .64], tint: [1, 1, 1],
    mats: ['redsand', 'redsand', 'desertpave', 'redrock', 'redrock', 'redsoil'],
    h(x, z) { const wx = x + 30 * noise(x / 90, z / 90 + 3), wz = z + 30 * noise(x / 90 + 8, z / 90), f = fbm(wx / 210 + 2.2, wz / 210 + .6, 4, .45), dunes = 2.2 * Math.pow(1 - Math.abs(noise(x / 38 + z / 90, z / 60)), 2), t = (a, b) => ss(a, b, f), wash = Math.abs(river(z * .7 - 40, x * .8 + 80)); return 6 + dunes * (1 - t(.12, .2)) + 6 * fbm(x / 150, z / 150, 3) + 15 * t(.17, .235) + 15 * t(.33, .39) + 1.2 * noise(x / 13, z / 13) * t(.16, .2) - 7 * ss(24, 9, wash); } },
  { id: 'winter', name: 'Winter hills', water: 0, ice: true, trees: { pine: 1, leaf: 0, density: .6, snow: 1 }, grass: 0, haze: [.80, .86, .93], tint: [1, 1, 1],
    mats: ['snow', 'snow', 'snow', 'rock', 'snow', 'snow'], snow: -99,
    h(x, z) { const l = Math.hypot((x + 90) / 1.35, z - 60) + 22 * noise(x / 60, z / 60), wx = x + 25 * noise(x / 130, z / 130), hill = 5 + 44 * ridge(wx / 360 + 6, z / 360 + 2, 5, .46) + 12 * fbm(wx / 150, z / 150, 4); return mix(-2.5, mix(2.2, Math.max(2.2, hill), ss(75, 210, l)), ss(58, 78, l)); } },
  { id: 'plain', name: 'Flat country', water: 0, shore: -.3, trees: { pine: .1, leaf: 1, density: .22 }, grass: 1.1, haze: [.74, .83, .90], tint: [1.04, 1.02, .9],
    mats: ['soil', 'turf', 'meadow', 'rock', 'turf', 'soil'],
    h(x, z) { const l = Math.hypot(x - 130, (z + 120) * 1.4) + 18 * noise(x / 50, z / 50); return mix(-2.4, 2.6 + 3.2 * fbm(x / 210, z / 210, 3) + 1.2 * fbm(x / 60, z / 60, 3), ss(34, 62, l)); } },
];

export class Land {
  constructor() { this.base = new Float32Array(NN); this.H = new Float32Array(NN); this.mask = new Uint8Array(NN * 4); this.nrm = new Uint8Array(NN * 4); }
  /** Fill the base from a landscape and wear gullies into it. */
  make(id) {
    const d = this.def = LANDS.find((l) => l.id === id) || LANDS[0], b = this.base; this.water = d.water == null ? -999 : d.water;
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) b[k] = d.h(i * CELL - HALF, j * CELL - HALF);
    if (d.id !== 'plain') this.erode(d.id === 'desert' ? 24000 : 52000, d.id === 'desert' ? .5 : 1);
    this.H.set(b); this.mask.fill(0); this.orig = b.slice();
  }
  /** Raindrops that roll downhill, pick up soil and drop it where they slow down. Worked on every other cell, then spread back. */
  erode(drops, k) {
    const M = (N - 1) / 2 + 1, h = new Float32Array(M * M), b = this.base; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) h[j * M + i] = b[j * 2 * N + i * 2]; const o = h.slice(); let sd = 12345; const R = () => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let q = 0; q < drops; q++) {
      let x = 2 + R() * (M - 5), y = 2 + R() * (M - 5), dx = 0, dy = 0, v = 1, w = 1, s = 0;
      for (let n = 0; n < 34; n++) {
        const i = x | 0, j = y | 0, u = x - i, t = y - j, a = j * M + i, h00 = h[a], h10 = h[a + 1], h01 = h[a + M], h11 = h[a + M + 1], gx = (h10 - h00) * (1 - t) + (h11 - h01) * t, gy = (h01 - h00) * (1 - u) + (h11 - h10) * u, H = h00 * (1 - u) * (1 - t) + h10 * u * (1 - t) + h01 * (1 - u) * t + h11 * u * t;
        if (H < this.water + .6) break; dx = dx * .12 - gx * .88; dy = dy * .12 - gy * .88; const l = Math.hypot(dx, dy); if (l < 1e-5) break; dx /= l; dy /= l; const X = x + dx, Y = y + dy; if (X < 2 || Y < 2 || X > M - 4 || Y > M - 4) break;
        const I = X | 0, J = Y | 0, U = X - I, T = Y - J, A = J * M + I, H2 = h[A] * (1 - U) * (1 - T) + h[A + 1] * U * (1 - T) + h[A + M] * (1 - U) * T + h[A + M + 1] * U * T, dh = H2 - H, cap = Math.max(-dh, .012) * v * w * 2.6;
        const put = (m) => { h[a] += m * (1 - u) * (1 - t); h[a + 1] += m * u * (1 - t); h[a + M] += m * (1 - u) * t; h[a + M + 1] += m * u * t; };
        if (s > cap || dh > 0) { const m = dh > 0 ? Math.min(dh, s) : (s - cap) * .3; s -= m; put(m); } else { const m = Math.min((cap - s) * .16 * k, -dh); s += m; put(-m); }
        v = Math.sqrt(Math.max(.05, v * v - dh * 3)); w *= .965; x = X; y = Y;
      }
    }
    const d = new Float32Array(M * M); for (let q = 0; q < d.length; q++) d[q] = h[q] - o[q]; for (let p = 0; p < 2; p++) { const e = d.slice(); for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) { const a = j * M + i; d[a] = e[a] * .4 + (e[a - 1] + e[a + 1] + e[a - M] + e[a + M]) * .15; } }
    for (let j = 0, q = 0; j < N; j++) { const y = j / 2, J = Math.min(M - 2, y | 0), t = y - J; for (let i = 0; i < N; i++, q++) { const x = i / 2, I = Math.min(M - 2, x | 0), u = x - I, a = J * M + I, f = ss(0, 40, Math.min(i, j, N - 1 - i, N - 1 - j)); b[q] += clamp(((d[a] * (1 - u) + d[a + 1] * u) * (1 - t) + (d[a + M] * (1 - u) + d[a + M + 1] * u) * t), -5, 4) * f; } }
  }
  at(a, x, z) { let u = clamp((x + HALF) / CELL, 0, N - 1.001), v = clamp((z + HALF) / CELL, 0, N - 1.001); const i = u | 0, j = v | 0, k = j * N + i; u -= i; v -= j; return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + N] * (1 - u) + a[k + N + 1] * u) * v; }
  ground(x, z) { return this.at(this.base, x, z); }
  height(x, z) { return this.at(this.H, x, z); }
  slope(x, z) { const e = 1.2; return Math.hypot(this.height(x + e, z) - this.height(x - e, z), this.height(x, z + e) - this.height(x, z - e)) / (2 * e); }
  maskAt(x, z, c) { const i = clamp(Math.round((x + HALF) / CELL), 0, N - 1), j = clamp(Math.round((z + HALF) / CELL), 0, N - 1); return this.mask[(j * N + i) * 4 + c]; }
  /** Where a ray meets the ground (or the water). Returns [x, y, z] or null. */
  hit(o, d, wet = true) {
    let t = 0; if (o[1] > 160 && d[1] < 0) t = (160 - o[1]) / d[1]; let p = t;
    for (let n = 0; n < 900; n++) { const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t, g = this.height(x, z), h = wet ? Math.max(g, this.water) : g; if (y < h) { let a = p, b = t; for (let q = 0; q < 14; q++) { const m = (a + b) / 2, X = o[0] + d[0] * m, Z = o[2] + d[2] * m, G = this.height(X, Z); if (o[1] + d[1] * m < (wet ? Math.max(G, this.water) : G)) b = m; else a = m; } const X = o[0] + d[0] * b, Z = o[2] + d[2] * b; return Math.abs(X) > HALF + 5 || Math.abs(Z) > HALF + 5 ? null : [X, o[1] + d[1] * b, Z]; } p = t; t += Math.max(.25, (y - h) * .42); if (t > 2400) return null; }
    return null;
  }
  /** Slopes and a cheap sky-view shade, for a block of cells. */
  normals(i0, j0, i1, j1) {
    const { H, nrm } = this; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * N + i, l = i > 0 ? H[k - 1] : H[k], r = i < N - 1 ? H[k + 1] : H[k], u = j > 0 ? H[k - N] : H[k], d = j < N - 1 ? H[k + N] : H[k], a = (l - r) / (2 * CELL), b = (u - d) / (2 * CELL), q = 1 / Math.sqrt(a * a + 1 + b * b);
      let s = 0; const e = 9; if (i > e && j > e && i < N - e - 1 && j < N - e - 1) s = Math.max(0, H[k - e] - H[k]) + Math.max(0, H[k + e] - H[k]) + Math.max(0, H[k - e * N] - H[k]) + Math.max(0, H[k + e * N] - H[k]) + (Math.max(0, H[k - 3] - H[k]) + Math.max(0, H[k + 3] - H[k]) + Math.max(0, H[k - 3 * N] - H[k]) + Math.max(0, H[k + 3 * N] - H[k])) * 1.6;
      nrm[k * 4] = 127.5 + a * q * 127.5; nrm[k * 4 + 1] = 127.5 + b * q * 127.5; nrm[k * 4 + 2] = 255 / (1 + s * .055); nrm[k * 4 + 3] = 255;
    }
  }
}
