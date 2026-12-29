// Small maths, noise and random helpers shared by every module.
export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
/** Smooth minimum and maximum: k is the size of the rounded corner in metres. */
export const smin = (a, b, k) => { const h = clamp(.5 + (b - a) / (2 * k), 0, 1); return mix(b, a, h) - k * h * (1 - h); };
export const smax = (a, b, k) => -smin(-a, -b, k);

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const P = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
{ const r = rng(911), p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; for (let i = 0; i < 256; i++) { const a = r() * TAU; GX[i] = Math.cos(a) * 1.5; GY[i] = Math.sin(a) * 1.5; } }
/** Gradient noise, about -1 to 1. */
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = i & 255, b = j & 255;
  const g = (h, p, q) => GX[h] * p + GY[h] * q, h00 = P[P[a] + b], h10 = P[P[a + 1] + b], h01 = P[P[a] + b + 1], h11 = P[P[a + 1] + b + 1];
  const s = u * u * u * (u * (u * 6 - 15) + 10), t = v * v * v * (v * (v * 6 - 15) + 10);
  return mix(mix(g(h00, u, v), g(h10, u - 1, v), s), mix(g(h01, u, v - 1), g(h11, u - 1, v - 1), s), t);
}
export function fbm(x, y, oct = 4, gain = .5) { let a = 1, s = 0, n = 0; for (let o = 0; o < oct; o++) { s += a * noise(x, y); n += a; a *= gain; const X = x * 1.62 + y * 1.18 + 7.3; y = y * 1.62 - x * 1.18 + 3.1; x = X; } return s / n; }
/** Sharp crests, 0 to 1. */
export function ridge(x, y, oct = 4, gain = .5) { let a = 1, s = 0, n = 0, w = 1; for (let o = 0; o < oct; o++) { let v = 1 - Math.abs(noise(x, y)); v *= v; s += a * v * w; n += a; w = clamp(v * 1.4, 0, 1); a *= gain; const X = x * 1.62 + y * 1.18 + 7.3; y = y * 1.62 - x * 1.18 + 3.1; x = X; } return s / n; }
export const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Signed distance from a point to a closed polygon [[x,z],...]: negative inside. */
export function sdPoly(p, x, z) {
  let d = 1e18, s = 1; const n = p.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = p[i], b = p[j], ex = b[0] - a[0], ez = b[1] - a[1], wx = x - a[0], wz = z - a[1], t = clamp((wx * ex + wz * ez) / (ex * ex + ez * ez || 1), 0, 1), qx = wx - ex * t, qz = wz - ez * t;
    d = Math.min(d, qx * qx + qz * qz); const c1 = z >= a[1], c2 = z < b[1], c3 = ex * wz > ez * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}
