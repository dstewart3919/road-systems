// From a finger stroke to a buildable route, and from routes to ground.
//   centre()   smooth line with no bend tighter than the type allows
//   profile()  heights: follows the land, never steeper than the type allows, meets what it crosses
//   structures where it leaves the ground: bridges over dips, water and other routes, tunnels through hills
//   apply()    presses every route into the height map: level bed, cuttings, banks, drains
import { clamp, mix, ss, smin, smax, sdPoly, noise, fbm } from './util.js';
import { N, CELL, HALF, NN } from './land.js';
import { TYPE, section, secY, relief } from './types.js';

let uid = 1;
export const DEF = { width: 1, grade: 1, smooth: 1, bank: 1, cross: 'auto', bridge: 'auto', sides: true, wear: .4, style: 0, train: 'auto', station: true };
export function makeRoute(type, pts, o = {}) { const T = TYPE[type]; return { id: uid++, type, T, pts: pts.map((p) => [p[0], p[1]]), W: o.W || T.w || 0, o: { ...DEF, ...o }, seed: (uid * 7919) % 9973 }; }

/* ---------- drawing helpers ---------- */
/** Fewer points, same shape (Ramer-Douglas-Peucker). */
export function simplify(p, eps) {
  if (p.length < 3) return p.slice(); const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const st = [[0, p.length - 1]];
  while (st.length) { const [a, b] = st.pop(), [ax, az] = p[a], dx = p[b][0] - ax, dz = p[b][1] - az, l = Math.hypot(dx, dz); let m = 0, mi = -1; for (let i = a + 1; i < b; i++) { const d = l < .01 ? Math.hypot(p[i][0] - ax, p[i][1] - az) : Math.abs((p[i][0] - ax) * dz - (p[i][1] - az) * dx) / l; if (d > m) { m = d; mi = i; } } if (m > eps) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
  return p.filter((_, i) => keep[i]);
}
export const lengthOf = (p) => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };

function resample(X, Z, ds, closed) {
  let L = 0; const n = X.length, S = [0]; for (let i = 1; i < n; i++) { L += Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]); S.push(L); }
  const m = Math.max(5, Math.round(L / ds)), x = new Float64Array(m + 1), z = new Float64Array(m + 1); let j = 0;
  for (let i = 0; i <= m; i++) { const s = L * i / m; while (j < n - 2 && S[j + 1] < s) j++; const k = clamp((s - S[j]) / (S[j + 1] - S[j] || 1), 0, 1); x[i] = mix(X[j], X[j + 1], k); z[i] = mix(Z[j], Z[j + 1], k); }
  return { x, z, L, n: m + 1, ds: L / m };
}
/** Smooth line through the points, spread out where a bend would be tighter than R. */
export function centre(pts, R, ds = 1) { // a shape too small for its type's widest bend would shrink away: ease the limit until it holds
  const want = lengthOf(pts) * .6; let r; for (let k = 0; k < 7; k++) { r = curve(pts, R, ds); if (r.L >= want && r.n > 4) break; R *= .5; } return r;
}
function curve(pts, R, ds) {
  const p = pts.length > 1 ? pts : [pts[0], [pts[0][0] + 1, pts[0][1]]], M = p.length - 1, loop = M > 2 && Math.hypot(p[0][0] - p[M][0], p[0][1] - p[M][1]) < .5, X = [], Z = []; { const l = lengthOf(p); if (Math.hypot(p[0][0] - p[M][0], p[0][1] - p[M][1]) < l * .5) R = Math.min(R, l / 7.6); } const q = (i) => (loop ? p[((i % M) + M) % M] : p[clamp(i, 0, M)]);
  for (let i = 0; i < M; i++) { const a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2), l = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.max(1, Math.ceil(l / ds)), la = Math.hypot(b[0] - a[0], b[1] - a[1]) || l, ld = Math.hypot(d[0] - c[0], d[1] - c[1]) || l; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; for (const [o, u] of [[X, 0], [Z, 1]]) { const m0 = (c[u] - a[u]) / (l + la) * l, m1 = (d[u] - b[u]) / (l + ld) * l; o.push((2 * t3 - 3 * t2 + 1) * b[u] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[u] + (t3 - t2) * m1); } } }
  const e = q(M); X.push(e[0]); Z.push(e[1]);
  let r = resample(X, Z, ds); const m = Math.max(2, Math.round(Math.min(5, R * .35) / r.ds)), W = (n) => (i) => (loop ? ((i % (n - 1)) + n - 1) % (n - 1) : i);
  for (let it = 0; it < 420; it++) { let worst = 0; const x = r.x.slice(), z = r.z.slice(), n = r.n, I = W(n); for (let i = loop ? 0 : 1; i < n - 1; i++) { const w = loop ? m : Math.min(m, i, n - 1 - i), h = w * r.ds, a = I(i - w), b = I(i + w), dx = (r.x[a] + r.x[b]) / 2 - r.x[i], dz = (r.z[a] + r.z[b]) / 2 - r.z[i], k = 2 * Math.hypot(dx, dz) / (h * h); if (k > 1 / R) { const f = Math.min(.5, (1 - 1 / (R * k)) * .9 + .06); x[i] += dx * f; z[i] += dz * f; worst = Math.max(worst, k * R); } } if (loop) { x[n - 1] = x[0]; z[n - 1] = z[0]; } r.x = x; r.z = z; if (worst < 1.06) break; if (it % 30 === 29) r = resample(x, z, ds); }
  for (let it = 0; it < 3; it++) { const x = r.x.slice(), z = r.z.slice(), n = r.n, I = W(n); for (let i = loop ? 0 : 1; i < n - 1; i++) { const a = I(i - 1), b = I(i + 1); x[i] = r.x[i] * .5 + (r.x[a] + r.x[b]) * .25; z[i] = r.z[i] * .5 + (r.z[a] + r.z[b]) * .25; } if (loop) { x[n - 1] = x[0]; z[n - 1] = z[0]; } r.x = x; r.z = z; }
  r = resample(r.x, r.z, ds); const n = r.n, I = W(n); r.loop = loop; r.tx = new Float32Array(n); r.tz = new Float32Array(n); for (let i = 0; i < n; i++) { const a = loop ? I(i - 1) : Math.max(0, i - 1), b = loop ? I(i + 1) : Math.min(n - 1, i + 1), l = Math.hypot(r.x[b] - r.x[a], r.z[b] - r.z[a]) || 1; r.tx[i] = (r.x[b] - r.x[a]) / l; r.tz[i] = (r.z[b] - r.z[a]) / l; }
  return r;
}
/** Position on the line at distance s: x, z, direction, height. The right-hand side is (-tz, tx). */
export function at(r, s, o = {}) { const c = r.c, u = clamp(s / c.ds, 0, c.n - 1.001), i = u | 0, f = u - i; o.x = mix(c.x[i], c.x[i + 1], f); o.z = mix(c.z[i], c.z[i + 1], f); const a = mix(c.tx[i], c.tx[i + 1], f), b = mix(c.tz[i], c.tz[i + 1], f), l = Math.hypot(a, b) || 1; o.tx = a / l; o.tz = b / l; if (r.y) { o.y = mix(r.y[i], r.y[i + 1], f); o.g = (r.y[i + 1] - r.y[i]) / c.ds; } return o; }
/** Nearest place on a route to (x, z), searched between s0 and s1. Returns [s, t, distance]; t is positive on the right. */
export function near(r, x, z, s0 = 0, s1 = 1e9) {
  const c = r.c, a = clamp(Math.floor(s0 / c.ds), 0, c.n - 2), b = clamp(Math.ceil(s1 / c.ds), 1, c.n - 1); let bd = 1e18, bs = 0, bt = 0; const st = b - a > 60 ? 6 : 1; let bi = a;
  for (let i = a; i <= b; i += st) { const d = (c.x[i] - x) ** 2 + (c.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } } bd = 1e18;
  for (let i = Math.max(a, bi - st - 1); i < Math.min(b, bi + st + 1); i++) { const ex = c.x[i + 1] - c.x[i], ez = c.z[i + 1] - c.z[i], wx = x - c.x[i], wz = z - c.z[i], u = clamp((wx * ex + wz * ez) / (ex * ex + ez * ez), 0, 1), qx = wx - ex * u, qz = wz - ez * u, d = qx * qx + qz * qz; if (d < bd) { bd = d; bs = (i + u) * c.ds; bt = -ez * wx + ex * wz > 0 ? 1 : -1; } }
  const d = Math.sqrt(bd); return [bs, bt * d, d];
}

/* ---------- railways ---------- */
/** How far the track leans into a bend (radians, positive: right side down). Level near roads, switches and ends. */
export function cantAt(r, s) { const q = r.T.rail; if (!q || q.flush || q.mono || r.T.dead) return 0; const c = r.c; if (r.cc !== c) { const n = c.n, k = Math.max(2, Math.round(8 / c.ds)), v = new Float64Array(n); for (let i = 0; i < n; i++) { const a = Math.max(0, i - k), b = Math.min(n - 1, i + k); v[i] = clamp((c.tx[a] * c.tz[b] - c.tz[a] * c.tx[b]) / ((b - a) * c.ds) * 7, -.085, .085); } r.cv = Float32Array.from(boxf(boxf(v, k * 2), k * 2)); r.cc = c; } let f = 1; for (const j of r.joins) f = Math.min(f, ss(9, 34, Math.abs(j.s - s))); if (r.sta) f = Math.min(f, ss(0, 22, Math.max(r.sta.a - s, s - r.sta.b))); if (!c.loop) f = Math.min(f, ss(2, 24, Math.min(s, c.L - s))); return f * r.cv[clamp(Math.round(s / c.ds), 0, c.n - 1)]; }
/** A railway that ends on another of its own kind swings round to join it, so trains can switch across. */
function branch(r, done) {
  r.merge = []; if (!r.T.rail || r.T.rail.mono) return r.pts; let p = r.pts; for (const e of [1, 0]) { const l = p.length, E = p[e ? l - 1 : 0]; for (const o of done) { const q = o.T.rail; if (!q || q.mono || o.T.dead || r.T.dead || q.gauge !== r.T.rail.gauge || q.tracks.length !== r.T.rail.tracks.length || !!q.rack !== !!r.T.rail.rack) continue; const [so, , d] = near(o, E[0], E[1]); if (d > Math.max(1.4, o.S.hc + .8)) continue;
      const w = e ? p : p.slice().reverse(); let len = 0, k = w.length - 1; while (k > 0 && len < 30) { len += Math.hypot(w[k][0] - w[k - 1][0], w[k][1] - w[k - 1][1]); k--; } const A = at(o, so, {}), dx = A.x - w[k][0], dz = A.z - w[k][1], dl = Math.hypot(dx, dz) || 1, cs = (dx * A.tx + dz * A.tz) / dl; let g = cs >= 0 ? 1 : -1; const room = (v) => (v > 0 ? o.c.L - so : so); if (!o.c.loop && room(g) < 14 && room(-g) > 40 && Math.abs(cs) < .6) g = -g; const th = Math.acos(clamp(cs * g, -1, 1)), T = clamp(Math.max(r.T.R, 26) * Math.tan(Math.min(th, 2.2) / 2) + 6, 14, 85), T2 = Math.min(T, room(g) - 1); if (T2 < 6) continue;
      let cut = 0, m = w.length - 1, P0 = w[0]; while (m > 0) { const s = Math.hypot(w[m][0] - w[m - 1][0], w[m][1] - w[m - 1][1]); if (cut + s >= T) { const u = (T - cut) / s; P0 = [mix(w[m][0], w[m - 1][0], u), mix(w[m][1], w[m - 1][1], u)]; break; } cut += s; m--; } const s1 = so + g * T2, B = at(o, s1, {}), out = w.slice(0, Math.max(1, m)); if (m === 0) out[0] = w[0]; for (let i = 0; i <= 6; i++) { const t = i / 7; out.push([(1 - t) ** 2 * P0[0] + 2 * t * (1 - t) * A.x + t * t * B.x, (1 - t) ** 2 * P0[1] + 2 * t * (1 - t) * A.z + t * t * B.z]); } out.push([B.x, B.z]); p = e ? out : out.reverse(); r.merge.push({ e, o, so: s1, g }); break; } } return p;
}

/* ---------- crossings ---------- */
function boxes(c) { if (c.bx) return c.bx; const o = []; for (let i = 0; i < c.n - 1; i += 16) { const e = Math.min(c.n - 1, i + 16); let a = 1e9, b = 1e9, d = -1e9, f = -1e9; for (let k = i; k <= e; k++) { a = Math.min(a, c.x[k]); d = Math.max(d, c.x[k]); b = Math.min(b, c.z[k]); f = Math.max(f, c.z[k]); } o.push([i, e, a, b, d, f]); } return (c.bx = o); }
function meet(A, B) {
  const a = A.c, b = B.c, out = [];
  for (const p of boxes(a)) for (const q of boxes(b)) { if (p[2] > q[4] || q[2] > p[4] || p[3] > q[5] || q[3] > p[5]) continue; for (let i = p[0]; i < p[1]; i++) for (let j = q[0]; j < q[1]; j++) { const rx = a.x[i + 1] - a.x[i], rz = a.z[i + 1] - a.z[i], sx = b.x[j + 1] - b.x[j], sz = b.z[j + 1] - b.z[j], D = rx * sz - rz * sx; if (Math.abs(D) < 1e-9) continue; const wx = b.x[j] - a.x[i], wz = b.z[j] - a.z[i], u = (wx * sz - wz * sx) / D, v = (wx * rz - wz * rx) / D; if (u >= 0 && u < 1 && v >= 0 && v < 1) out.push({ s: (i + u) * a.ds, so: (j + v) * b.ds, end: 0 }); } }
  const ends = (P, Q, sw) => { for (const e of [0, 1]) { const i = e ? P.c.n - 1 : 0, [s, , d] = near(Q, P.c.x[i], P.c.z[i]); if (d < Math.max(1.2, Q.S.hc + .6)) { const sp = e ? P.c.L : 0; const m = out.find((o) => Math.abs((sw ? o.so : o.s) - sp) < Q.S.hc + 3); if (m) { m.end = sw ? 2 : 1; if (sw) { m.so = sp; m.s = s; } else { m.s = sp; m.so = s; } } else out.push(sw ? { s, so: sp, end: 2 } : { s: sp, so: s, end: 1 }); } } }; ends(A, B, false); ends(B, A, true);
  out.sort((p, q) => p.s - q.s); const o2 = []; for (const m of out) { const l = o2[o2.length - 1]; if (l && m.s - l.s < 9 && Math.abs(m.so - l.so) < 9) continue; const i = clamp(Math.round(m.s / a.ds), 0, a.n - 1), j = clamp(Math.round(m.so / b.ds), 0, b.n - 1); m.sin = clamp(Math.abs(a.tx[i] * b.tz[j] - a.tz[i] * b.tx[j]), .22, 1); o2.push(m); } return o2;
}
/** Level, over or under? "over" means the newer route A goes over B. */
function decide(A, B, m, land) {
  if (m.end) return 'level'; if (A.T.elevated) return 'over'; if (B.T.elevated) return 'pass'; const c = A.o.cross, low = at(B, m.so).y - A.T.clear - 1.6 < land.water + .5; if (c !== 'auto') return c === 'under' && low ? 'over' : c;  // no road under the water table
  const sep = (a, b) => (a.over || 0) + (b.over || 0) >= 1 || (a.over && b.over); if (sep(A.T, B.T)) return 'over';
  // where the other route already runs deep in a cutting or high on a bank, going straight over or under it is the natural way
  const p = at(B, m.so), d = land.ground(p.x, p.z) - p.y; if (d > B.T.clear + .6) return 'over'; if (-d > A.T.clear + 1.2 && !low) return 'under'; return 'level';
}

/* ---------- heights ---------- */
const boxf = (a, h) => { const n = a.length, P = new Float64Array(n + 1), o = new Float64Array(n); for (let i = 0; i < n; i++) P[i + 1] = P[i] + a[i]; for (let i = 0; i < n; i++) { const w = Math.min(h, i, n - 1 - i); o[i] = (P[i + w + 1] - P[i - w]) / (2 * w + 1); } return o; };
function profile(r, land) {
  const c = r.c, n = c.n, ds = c.ds, T = r.T, G = T.grade * r.o.grade, g = new Float64Array(n), lo = new Float64Array(n), raise = T.raised || 0, hw = r.S.hc * .75, wl = land.water;
  for (let i = 0; i < n; i++) { let a = 0, m = 1e9; for (const t of [-1, 0, 1]) { const h = land.ground(c.x[i] - c.tz[i] * hw * t, c.z[i] + c.tx[i] * hw * t); a += h / 3; m = Math.min(m, h); } lo[i] = m; r.wet[i] = land.ground(c.x[i], c.z[i]) < wl - .08 ? 1 : 0; g[i] = Math.max(a + raise, a < wl + .5 || r.wet[i] ? wl + T.free : -1e9); }
  r.g = g; r.lo = lo; let U = g.slice(), D = g.slice(); for (let i = 1; i < n; i++) { U[i] = Math.max(U[i], U[i - 1] - G * ds); D[i] = Math.min(D[i], D[i - 1] + G * ds); } for (let i = n - 2; i >= 0; i--) { U[i] = Math.max(U[i], U[i + 1] - G * ds); D[i] = Math.min(D[i], D[i + 1] + G * ds); }
  const k = T.elevated ? .85 : .2, wmin = (i) => (r.wet[i] ? wl + T.free : -1e9); let y = U.map((u, i) => mix(D[i], u, k));
  const lift = (dir, sc, pl, h) => { for (let i = 0; i < n; i++) { const d = Math.max(0, Math.abs(i * ds - sc) - pl), v = h - dir * G * d; y[i] = dir > 0 ? Math.max(y[i], v) : Math.min(y[i], v); } };
  for (const m of r.cross) if (m.mode === 'over') lift(1, m.s, (m.o.S.wF + 4) / m.sin, at(m.o, m.so).y + m.o.T.clear + 1.5); else if (m.mode === 'under') lift(-1, m.s, (m.o.S.edge + 2) / m.sin, at(m.o, m.so).y - T.clear - 1.4);
  const sm = Math.max(1, Math.round(T.vs * r.o.smooth / 3 / ds)); for (let p = 0; p < 3; p++) y = boxf(y, sm);
  const W = T.elevated ? null : wmin; if (W) { let need = 0; for (let i = 0; i < n; i++) need = Math.max(need, W(i) - y[i]); if (need > .05) { const e = new Float64Array(n); for (let i = 0; i < n; i++) e[i] = Math.max(0, W(i) - y[i]); for (let i = 1; i < n; i++) e[i] = Math.max(e[i], e[i - 1] - G * ds); for (let i = n - 2; i >= 0; i--) e[i] = Math.max(e[i], e[i + 1] - G * ds); const e2 = boxf(boxf(e, sm), sm); for (let i = 0; i < n; i++) y[i] += Math.max(e[i], e2[i]); } }
  const bump = (sc, e, R) => { for (let i = 0; i < n; i++) { const d = Math.abs(i * ds - sc) / R; if (d < 1) y[i] += e * (.5 + .5 * Math.cos(d * Math.PI)); } }, val = (s) => { const u = clamp(s / ds, 0, n - 1.001), i = u | 0; return mix(y[i], y[i + 1], u - i); };
  for (let q = 0; q < 4; q++) { for (const m of r.cross) { const oy = at(m.o, m.so).y; if (m.mode === 'level') { const e = oy - val(m.s); bump(m.s, e, clamp(Math.abs(e) / (G * .55), 10 + r.S.hc * 2, 190)); } else if (m.mode === 'over') { const e = oy + m.o.T.clear + 1.3 - val(m.s); if (e > 0) bump(m.s, e, clamp(e / (G * .5), 26, 190)); } else if (m.mode === 'under') { const e = oy - T.clear - 1.2 - val(m.s); if (e < 0) bump(m.s, e, clamp(-e / (G * .5), 26, 190)); } } }
  if (c.loop) { const e = (y[n - 1] - y[0]) / 2, R = Math.min(90, c.L / 3); for (let i = 0; i < n; i++) { const a = i * ds, b = c.L - a; if (a < R) y[i] += e * (.5 + .5 * Math.cos(a / R * Math.PI)); if (b < R) y[i] -= e * (.5 + .5 * Math.cos(b / R * Math.PI)); } }
  for (const m of r.merge || []) for (let i = 0; i < n; i++) { const d = m.e ? c.L - i * ds : i * ds; if (d > 46) continue; const [so] = near(m.o, c.x[i], c.z[i], m.so - 70, m.so + 70); y[i] = mix(y[i], at(m.o, so).y, ss(44, 12, d)); }
  r.y = Float32Array.from(y); let mg = 0; for (let i = 3; i < n - 3; i++) mg = Math.max(mg, Math.abs(y[i + 3] - y[i - 3]) / (6 * ds)); r.maxG = mg;
}
function structures(r, land) {
  const { c, T, S, y, lo } = r, n = c.n, ds = c.ds, wl = land.water, br = [], tn = [], B = new Uint8Array(n), Tn = new Uint8Array(n); r.br = br; r.tn = tn; r.open = new Uint8Array(n).fill(1);
  if (T.elevated) { r.open.fill(0); return; }
  if (!T.stilts) for (let i = 0; i < n; i++) { const d = y[i] - Math.max(lo[i], -99); if (d > T.fill || (r.wet[i] && T.bridge.length)) B[i] = 1; if (-d > T.cut) Tn[i] = 1; }
  for (const m of r.cross) if (m.mode === 'over') { const h = (m.o.S.edge + (m.o.T.ditch ? 1.2 : .6)) / m.sin + S.hc * Math.sqrt(1 - m.sin * m.sin) / m.sin + .8; for (let i = 0; i < n; i++) if (Math.abs(i * ds - m.s) < h) B[i] = 1; }
  for (const h of r.gaps || []) for (let i = 0; i < n; i++) if (Math.abs(i * ds - h.s) < h.h) B[i] = 1;
  const runs = (M, join, grow, min, out) => { const o = []; let a = -1; for (let i = 0; i <= n; i++) { if (i < n && M[i]) { if (a < 0) a = i; } else if (a >= 0) { o.push([a, i - 1]); a = -1; } } for (const q of o) { while (q[0] > 0 && grow(q[0] - 1)) q[0]--; while (q[1] < n - 1 && grow(q[1] + 1)) q[1]++; } const z = []; for (const q of o) { const l = z[z.length - 1]; if (l && (q[0] - l[1]) * ds < join) l[1] = Math.max(l[1], q[1]); else z.push(q); } for (const q of z) if ((q[1] - q[0]) * ds >= min) out.push({ a: q[0] * ds, b: q[1] * ds }); };
  const ab = T.group === 'path' ? .7 : 3.4; runs(B, 14, (i) => y[i] - lo[i] > ab || r.wet[i], 1.5, br); runs(Tn, 24, (i) => lo[i] - y[i] > 6.6, 16, tn);
  for (const q of br) for (let i = Math.ceil(q.a / ds); i <= q.b / ds; i++) r.open[i] = 0; for (const q of tn) for (let i = Math.ceil(q.a / ds); i <= q.b / ds; i++) r.open[i] = 0;
  for (const q of br) { let d = 0; for (let i = Math.ceil(q.a / ds); i <= q.b / ds; i++) d = Math.max(d, y[i] - Math.max(-99, land.ground(c.x[i], c.z[i]))); q.h = d; q.len = q.b - q.a; }
}

/* ---------- lots ---------- */
function area(r, land, routes) {
  let p = simplify(r.pts, 2.2); if (p.length > 3 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 6) p.pop(); if (p.length < 3) { const [a, b] = [r.pts[0], r.pts[r.pts.length - 1]]; p = [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]]; }
  // square it up when it is nearly a box
  const ar = (q) => { let s = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }; let best = null; for (let k = 0; k < 90; k += 1.5) { const a = k * Math.PI / 180, u = [Math.cos(a), Math.sin(a)]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of p) { const x = q[0] * u[0] + q[1] * u[1], z = -q[0] * u[1] + q[1] * u[0]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } const A = (x1 - x0) * (z1 - z0); if (!best || A < best.A) best = { A, u, x0, x1, z0, z1 }; }
  const B = best, un = (x, z) => [x * B.u[0] - z * B.u[1], x * B.u[1] + z * B.u[0]]; if (Math.abs(ar(p)) > B.A * .8) p = [un(B.x0, B.z0), un(B.x1, B.z0), un(B.x1, B.z1), un(B.x0, B.z1)]; else { const o = []; for (let i = 0; i < p.length; i++) { const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length], l1 = Math.hypot(a[0] - b[0], a[1] - b[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]), q = Math.min(3, l1 / 2.2, l2 / 2.2); for (let k = 0; k <= 3; k++) { const t = k / 3, A = [b[0] + (a[0] - b[0]) / l1 * q, b[1] + (a[1] - b[1]) / l1 * q], C = [b[0] + (c[0] - b[0]) / l2 * q, b[1] + (c[1] - b[1]) / l2 * q]; o.push([(1 - t) ** 2 * A[0] + 2 * t * (1 - t) * b[0] + t * t * C[0], (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * b[1] + t * t * C[1]]); } } p = o; }
  if (ar(p) < 0) p.reverse(); r.poly = p; r.box = B; r.size = Math.abs(ar(p)); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); } r.bb = [x0, z0, x1, z1];
  // best-fitting plane, never steeper than 1 in 40, level with a road it touches
  let n = 0, s = 0, sx = 0, sz = 0, xx = 0, zz = 0; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; for (let x = x0; x < x1; x += 2.5) for (let z = z0; z < z1; z += 2.5) if (sdPoly(p, x, z) < 0) { const h = Math.max(land.ground(x, z), land.water + 1), X = x - cx, Z = z - cz; n++; s += h; sx += h * X; sz += h * Z; xx += X * X; zz += Z * Z; }
  let gx = xx ? clamp(sx / xx, -.025, .025) : 0, gz = zz ? clamp(sz / zz, -.025, .025) : 0, y0 = n ? s / n : land.ground(cx, cz); r.touch = [];
  for (const o of routes) { if (o.T.area || !o.y || o.T.elevated) continue; let m = null; for (let i = 0; i < o.c.n; i++) if (o.open[i]) { const d = sdPoly(p, o.c.x[i], o.c.z[i]); if (d < o.S.edge + 1.5 && (!m || d < m.d)) m = { d, x: o.c.x[i], z: o.c.z[i], y: o.y[i], i }; } if (m) r.touch.push({ o, ...m }); }
  if (r.touch.length) { // follow the road it opens onto: same height, and the same slope along it
    const t = r.touch.reduce((a, b) => (a.o.T.rank > b.o.T.rank ? a : b)), o = t.o; let a = null, b = null; for (let i = 0; i < o.c.n; i++) if (o.open[i] && sdPoly(p, o.c.x[i], o.c.z[i]) < o.S.edge + 1.5) { if (a == null) a = i; b = i; }
    if (b - a > 6 && Math.hypot(o.c.x[b] - o.c.x[a], o.c.z[b] - o.c.z[a]) > 5) { const dx = o.c.x[b] - o.c.x[a], dz = o.c.z[b] - o.c.z[a], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, g = clamp((o.y[b] - o.y[a]) / l, -.07, .07), c = clamp(-gx * uz + gz * ux, -.025, .025); gx = g * ux - c * uz; gz = g * uz + c * ux; const m = (a + b) >> 1; let s2 = 0; for (let i = a; i <= b; i++) s2 += o.y[i] - gx * (o.c.x[i] - cx) - gz * (o.c.z[i] - cz); y0 = s2 / (b - a + 1) - .04; } else y0 = t.y - gx * (t.x - cx) - gz * (t.z - cz) - .04; }
  r.plane = [y0, gx, gz, cx, cz]; r.yAt = (x, z) => y0 + gx * (x - cx) + gz * (z - cz);
}

/* ---------- solve everything ---------- */
export function solve(routes, land) {
  for (const r of routes) { r.S = section(r.T, r.W); r.cross = []; r.gaps = []; r.y = null; r.joins = []; }
  const done = []; for (const r of routes) {
    if (r.T.area) continue; const P = branch(r, done), key = P.map((p) => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(';') + r.T.R; if (r.key !== key) { r.c = centre(P, r.T.R, r.T.w < 2.5 ? .7 : 1); r.key = key; } r.wet = new Uint8Array(r.c.n); for (const o of done) for (const m of meet(r, o)) { const mode = decide(r, o, m, land); if (mode === 'pass') continue; r.cross.push({ o, s: m.s, so: m.so, sin: m.sin, end: m.end === 1, mode }); o.cross.push({ o: r, s: m.so, so: m.s, sin: m.sin, end: m.end === 2, mode: mode === 'over' ? 'below' : mode === 'under' ? 'above' : 'met' }); if (mode === 'under') o.gaps.push({ s: m.so, h: (r.S.edge + 1.4) / m.sin + o.S.hc * Math.sqrt(1 - m.sin * m.sin) / m.sin + .8 }); }
    profile(r, land); done.push(r);
  }
  for (const r of done) structures(r, land); for (const r of routes) if (r.T.area) area(r, land, done);
  // level junctions: each route remembers who else shares its ground, and which of the two stays whole
  const top = (a, b, m) => (!!a.T.rail !== !!b.T.rail ? !a.T.rail : m.end ? false : a.T.rank !== b.T.rank ? a.T.rank > b.T.rank : routes.indexOf(a) < routes.indexOf(b));
  for (const r of done) { r.joins = r.cross.filter((m) => m.mode === 'level' || m.mode === 'met').map((m) => { const back = m.o.cross.find((q) => q.o === r && Math.abs(q.s - m.so) < .01); return { o: m.o, s: m.s, so: m.so, sin: m.sin, end: m.end, oend: back ? back.end : false, top: !!r.T.rail === !!m.o.T.rail && back && back.end ? true : top(r, m.o, m) }; }); r.lots = []; }
  for (const r of routes) if (r.T.area) for (const t of r.touch) t.o.lots.push(r);
}

/** How far (x, z) is outside the running surface of every other route joined near s, and what height the leading one has there. */
export function joinAt(r, x, z, s, out) {
  let X = 99, K = 99, side = 0, yy = 0, wy = 0, J = null; const me = !!r.T.rail;
  for (const j of r.joins) {
    const o = j.o; if (out.nr && o.T.rail) continue; const reach = (o.S.edge + 14) / j.sin + 14; if (Math.abs(j.s - s) > reach) continue; const [so, , d] = near(o, x, z, j.so - 48, j.so + 48), track = o.T.rail && !me;
    if (track) { // a road over a railway: the road stays whole and lies level with the top of the rails
      const e = d - Math.max(...o.T.rail.tracks.map(Math.abs)) - 1.2; K = Math.min(K, e); const w = ss(6, .1, e); if (w > wy) { wy = w; yy = at(o, so).y - .052; } continue;
    }
    const e = d - (me && !o.T.rail ? o.S.edge : o.S.hc); if (e < X) { X = e; side = s < j.s ? 1 : -1; J = j; } if (!j.top && !me) { const w = ss(7, .4, e); if (w > wy) { wy = w; const q = at(o, so); yy = q.y + (e < 0 ? secY(o.T, o.S, d) : secY(o.T, o.S, o.S.hc)); } }
  }
  for (const a of r.lots) { const e = sdPoly(a.poly, x, z); if (e < X) { X = e; side = 0; J = { lot: a, top: true }; } }
  out.X = X; out.K = Math.min(X, K); out.side = side; out.y = yy; out.w = wy; out.J = J; return out;
}
const JO = {};
/** Height of the finished surface of a route at (x, z), s along and t across. */
export function surf(r, x, z, s, t) { const c = r.c, u = clamp(s / c.ds, 0, c.n - 1.001), i = u | 0; let y = mix(r.y[i], r.y[i + 1], u - i) + secY(r.T, r.S, t); if (r.joins.length) { joinAt(r, x, z, s, JO); if (JO.w > 0) y = mix(y, JO.y, JO.w); } return y; }

/* ---------- pressing routes into the ground ---------- */
const TD = new Float32Array(NN).fill(1e9), TS = new Float32Array(NN), TT = new Float32Array(NN);
/** Every cell near the open parts of a route, with its nearest place on it. */
function stamp(r) {
  const c = r.c, S = r.S, list = [], st = Math.max(1, Math.round(1.6 / c.ds)), tnEnd = new Set(); for (const q of r.tn) { tnEnd.add(q.a); tnEnd.add(q.b); }
  let i = 0; while (i < c.n - 1) {
    if (!r.open[i]) { i++; continue; } let e = i; while (e < c.n - 1 && e < i + st && r.open[e + 1]) e++; if (e === i) { if (i > 0 && r.open[i - 1]) { i++; continue; } e = Math.min(c.n - 1, i + 1); }
    const ax = c.x[i], az = c.z[i], ex = c.x[e] - ax, ez = c.z[e] - az, l2 = ex * ex + ez * ez, d = Math.max(Math.abs(r.y[i] - r.lo[i]), Math.abs(r.y[e] - r.lo[e])), R = S.wF + Math.min(34, d * 2.1 / Math.min(1, r.o.bank) + 5), capA = i === 0 || r.open[i - 1], capB = e === c.n - 1 || r.open[e + 1], flatA = !capA && r.tn.some((q) => Math.abs(q.b - i * c.ds) < 2.5), flatB = !capB && r.tn.some((q) => Math.abs(q.a - e * c.ds) < 2.5);
    const x0 = clamp(Math.floor((Math.min(ax, ax + ex) - R + HALF) / CELL), 1, N - 2), x1 = clamp(Math.ceil((Math.max(ax, ax + ex) + R + HALF) / CELL), 1, N - 2), z0 = clamp(Math.floor((Math.min(az, az + ez) - R + HALF) / CELL), 1, N - 2), z1 = clamp(Math.ceil((Math.max(az, az + ez) + R + HALF) / CELL), 1, N - 2);
    for (let j = z0; j <= z1; j++) for (let k = x0, q = j * N + x0; k <= x1; k++, q++) { const wx = k * CELL - HALF - ax, wz = j * CELL - HALF - az; let u = (wx * ex + wz * ez) / l2; if ((flatA && u < 0) || (flatB && u > 1)) continue; u = u < 0 ? 0 : u > 1 ? 1 : u; const qx = wx - ex * u, qz = wz - ez * u, D = qx * qx + qz * qz; if (D > R * R || D >= TD[q]) continue; if (TD[q] > 1e8) list.push(q); TD[q] = D; TS[q] = (i + (e - i) * u) * c.ds; TT[q] = -ez * wx + ex * wz > 0 ? 1 : -1; if ((i === 0 && u === 0 && wx * ex + wz * ez < 0) || (e === c.n - 1 && u === 1 && (wx - ex) * ex + (wz - ez) * ez > 0)) TS[q] = i === 0 && u === 0 ? -1 : c.L + 1; }
    i = e;
  }
  const n = list.length, idx = Uint32Array.from(list), s = new Float32Array(n), t = new Float32Array(n); let a = N, b = N, x = 0, z = 0; for (let q = 0; q < n; q++) { const k = idx[q]; s[q] = TS[k]; t[q] = Math.sqrt(TD[k]) * TT[k]; TD[k] = 1e9; const I = k % N, J = (k / N) | 0; if (I < a) a = I; if (I > x) x = I; if (J < b) b = J; if (J > z) z = J; } return { idx, s, t, n, box: n ? [a, b, x, z] : null };
}
function stampArea(r, land) {
  const out = [], [x0, z0, x1, z1] = r.bb; let far = 0; for (const p of r.poly) far = Math.max(far, Math.abs(r.yAt(p[0], p[1]) - land.ground(p[0], p[1]))); const R = r.T.verge + Math.min(34, far * 2.1 + 5), a = clamp(Math.floor((x0 - R + HALF) / CELL), 1, N - 2), b = clamp(Math.ceil((x1 + R + HALF) / CELL), 1, N - 2), c = clamp(Math.floor((z0 - R + HALF) / CELL), 1, N - 2), d = clamp(Math.ceil((z1 + R + HALF) / CELL), 1, N - 2);
  const idx = [], t = []; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const e = sdPoly(r.poly, i * CELL - HALF, j * CELL - HALF); if (e < R) { idx.push(j * N + i); t.push(e); } } return { idx: Uint32Array.from(idx), t: Float32Array.from(t), n: idx.length, box: [a, b, c, d].length ? [a, c, b, d] : null };
}
/** Rebuild H and the mask from the base. Returns the block of cells that changed. */
export function apply(routes, land) {
  const { H, base, mask } = land, old = land.dirtyBox; if (old) for (let j = old[1]; j <= old[3]; j++) { const a = j * N + old[0], b = j * N + old[2] + 1; H.set(base.subarray(a, b), a); mask.fill(0, a * 4, b * 4); }
  let box = null; const grow = (q) => { if (q) box = box ? [Math.min(box[0], q[0]), Math.min(box[1], q[1]), Math.max(box[2], q[2]), Math.max(box[3], q[3])] : q.slice(); }, set = (k, c, v) => { const q = k * 4 + c; if (v > mask[q]) mask[q] = v; };
  for (const r of routes) { if (r.T.elevated) { r.st = null; continue; } r.st = r.T.area ? stampArea(r, land) : stamp(r); grow(r.st.box); }
  const ord = [...routes].sort((a, b) => a.T.rank - b.T.rank || routes.indexOf(b) - routes.indexOf(a));
  for (const pass of [0, 1]) for (const r of ord) {
    const st = r.st; if (!st) continue; const T = r.T, S = r.S, bank = r.o.bank, fs = .56 / bank, cs = 1.02 / bank, soft = T.group === 'path' ? .35 : .9;
    if (T.area) { for (let q = 0; q < st.n; q++) { const k = st.idx[q], e = st.t[q], x = (k % N) * CELL - HALF, z = ((k / N) | 0) * CELL - HALF, y = r.yAt(x, z); if (e < T.verge) { H[k] = y - .05 - Math.max(0, e) * .04; if (e < -.7) set(k, 0, 255); if (e < .5) set(k, 3, 255); } else if (!pass) { const g = H[k], d = e - T.verge, h = smin(smax(g, y - .1 - d * fs, soft), y - .1 + d * cs, soft); H[k] = h; set(k, 1, clamp((g - h - .12) * 260, 0, 255)); set(k, 2, clamp((h - g - .3) * 200, 0, 255)); } else if (e < T.verge + 1) set(k, 3, 120); } continue; }
    const n = c_n(r), ds = r.c.ds, y = r.y, cov = S.edge - .35 - (T.soft ? .35 : 0), stilts = T.stilts, tnear = (s) => { let v = 0; for (const p of r.tn) v = Math.max(v, 1 - Math.min(Math.abs(s - p.a), Math.abs(s - p.b)) / 14); return v; }, hasT = r.tn.length > 0;
    if (stilts) { for (let q = 0; q < st.n; q++) { const k = st.idx[q], a = Math.abs(st.t[q]); if (a > S.edge + 1.2) continue; const u = clamp(st.s[q] / ds, 0, n - 1.001), i = u | 0, yy = mix(y[i], y[i + 1], u - i), lim = yy - (stilts === 'stones' ? .02 : .3); if (H[k] > lim) H[k] = mix(lim, H[k], ss(S.edge, S.edge + 1.2, a)); set(k, 3, a < S.edge + .4 ? 130 : 40); } continue; }
    for (let q = 0; q < st.n; q++) {
      const k = st.idx[q], t = st.t[q], a = Math.abs(t), s0 = st.s[q], cap = s0 < 0 || s0 > r.c.L, s = clamp(s0, 0, r.c.L), u = Math.min(s / ds, n - 1.001), i = u | 0; let yy = mix(y[i], y[i + 1], u - i);
      if (a < S.wF) {
        const x = (k % N) * CELL - HALF, z = ((k / N) | 0) * CELL - HALF; let h = yy + secY(T, S, t); if (r.joins.length) { joinAt(r, x, z, s, JO); if (JO.w > 0) h = mix(h, JO.y, JO.w); if (JO.X < 0 && a > S.edge) continue; if (T.ditch && JO.X < 3 && a > S.edge + T.verge) h = mix(h, yy + S.end, ss(3, .5, JO.X)); }
        if (T.ditch && a > S.edge + T.verge) { const g = base[k], f = ss(-.4, 1.1, h + .3 - g); if (f > 0) h = mix(h, yy + S.end - .06 - (a - S.edge - T.verge) * .2, f); }
        H[k] = h - (a < S.edge ? .035 : 0); if (!cap) set(k, 0, clamp(127.5 + (cov - a) / CELL * 110, 0, 255)); set(k, 3, a < S.edge + .3 ? 255 : a < S.edge + T.verge ? 150 : 90); if (a >= S.edge + T.verge) set(k, 1, 60);
      } else if (!pass) {
        const d = a - S.wF, e = yy + secY(T, S, S.wF - .01), g = H[k]; let c = cs; if (hasT) c = mix(cs, 5.5, clamp(tnear(s), 0, 1) ** 2); const h = smin(smax(g, e - d * fs, soft), e + d * c, soft * (hasT ? .4 : 1)), f = ss(60, 40, d); H[k] = mix(g, h, f); set(k, 1, clamp((g - h - .12) * 260, 0, 255)); set(k, 2, clamp((h - g - .3) * 200, 0, 255));
      }
    }
    // under a bridge: keep the ground off the deck. At a tunnel mouth: open the hill
    if (!pass) continue; const c = r.c, w = S.deck + 1.6; for (const b of r.br) for (let s = b.a; s <= b.b; s += .5) { const p = at(r, s), lim = p.y - 1.5 * ss(0, 3, Math.min(s - b.a, b.b - s)) - .35; for (let t = -w; t <= w; t += .5) { const I = Math.round((p.x - p.tz * t + HALF) / CELL), J = Math.round((p.z + p.tx * t + HALF) / CELL); if (I < 1 || J < 1 || I > N - 2 || J > N - 2) continue; const k = J * N + I; if (H[k] > lim) { H[k] = lim; set(k, 1, 200); } set(k, 3, 200); } }
    for (const b of r.tn) for (const [s0, g] of [[b.a, 1], [b.b, -1]]) for (let s = -.9; s <= 1.3; s += .3) { const p = at(r, s0 + s * g); for (let t = -S.deck - .4; t <= S.deck + .4; t += .3) { const I = Math.round((p.x - p.tz * t + HALF) / CELL), J = Math.round((p.z + p.tx * t + HALF) / CELL); if (I > 0 && J > 0 && I < N - 1 && J < N - 1) set(J * N + I, 0, 255); } }
  }
  const e = land.dirtyBox; land.dirtyBox = box; grow(e); return box && [Math.max(0, box[0] - 10), Math.max(0, box[1] - 10), Math.min(N - 1, box[2] + 10), Math.min(N - 1, box[3] + 10)];
}
const c_n = (r) => r.c.n;
/** Drop the heavy scratch data once the ground is done. */
export const tidy = (routes) => { for (const r of routes) r.st = null; };
