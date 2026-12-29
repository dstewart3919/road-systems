// Trains: where they go, how fast, when they stop, and everything on the line that answers to them.
// One train per track of a connected network, so two can never meet. A train follows a "way": a list of stretches
// {r, dir, a, b, t} that grows ahead of it, through switches from one railway onto the next.
import * as THREE from 'three';
import { clamp, mix, rng } from './util.js';
import { at, cantAt } from './route.js';
import { CAR, consist } from './stock.js';
import { smokeMat } from './mats.js';

const A = {}, B = {}, F = {}, K = {}, edge = (r, e) => { const i = e ? r.c.n - 1 : 0; return Math.max(Math.abs(r.c.x[i]), Math.abs(r.c.z[i])) > 288; };
const track = (r) => (r.T.rail.tracks.length > 1 ? 2 : 1);
/** Fastest speed at each metre of a line, so trains ease off before bends. */
function limits(r) { if (r.vc === r.c) return r.vl; const c = r.c, n = c.n, v = new Float32Array(n), k = Math.max(2, Math.round(9 / c.ds)); for (let i = 0; i < n; i++) { const a = Math.max(0, i - k), b = Math.min(n - 1, i + k), q = Math.abs(c.tx[a] * c.tz[b] - c.tz[a] * c.tx[b]) / ((b - a) * c.ds); v[i] = Math.min(r.T.speed, Math.sqrt(2.4 / Math.max(q, 1e-4))); } for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 3 * c.ds)); for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 3 * c.ds)); r.vc = r.c; r.vl = v; return v; }

export class Trains {
  constructor(world) { this.w = world; this.l = []; this.R = rng(77); this.on = true; const N = this.N = 56, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.pp = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.pq = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); for (const a of [this.pp, this.pq]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.pp); g.setAttribute('aQ', this.pq); this.puffs = Array.from({ length: N }, () => ({ a: 9, x: 0, y: 0, z: 0, d: 0 })); this.pi = 0; this.sm = world.add(new THREE.Mesh(g, smokeMat()), null, 8); this.sm.visible = false; this.lit = [0, 1, 2].map(() => ({ p: new THREE.Vector4(), d: new THREE.Vector3() })); }
  /** Work out the networks and give each track its train. Trains whose line did not change keep running. */
  fleet(routes) {
    const rs = routes.filter((r) => r.T.rail && !r.T.dead), keep = this.l; this.l = []; const net = new Map(rs.map((r) => [r, r])), root = (r) => { while (net.get(r) !== r) r = net.get(r); return r; };
    this.sw = new Map(rs.map((r) => [r, []])); for (const r of rs) for (const m of r.merge || []) if (rs.includes(m.o)) { this.sw.get(m.o).push({ r, e: m.e, so: m.so, g: m.g }); net.set(root(r), root(m.o)); }
    if (!this.on) return; const by = new Map(); for (const r of rs) { const k = root(r); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
    for (const [, g] of by) { const sig = g.map((r) => r.id + r.key + r.W + r.o.train).join(), n = track(g[0]), L = g.reduce((s, r) => s + r.c.L, 0); if (g.some((r) => r.o.train === 'none')) continue; for (let i = 0; i < n; i++) { const old = keep.find((t) => t.sig === sig && t.i === i && t.g.every((r, q) => r === g[q])); if (old) this.l.push(old); else { const t = { g, sig, i, L, u: 1, k: 1, id: g[0].id * 10 + i }; this.start(t); const free = Math.min(t.end - 25, L * (.3 + this.R() * .35)); if (t.open) { this.grow(t, free); t.h = Math.max(1, Math.min(free, t.end - 25)); } this.l.push(t); } } }
  }
  start(t) {
    const ends = []; for (const r of t.g) if (!r.c.loop) for (const e of [0, 1]) if (edge(r, e)) ends.push([r, e]); const R = this.R; let pick = ends[(R() * ends.length) | 0]; if (t.i < 2 && track(t.g[0]) === 2 && ends.length) pick = ends.find(([, e]) => e === t.i) || pick; const T = t.g[0].T, main = t.g.reduce((a, b) => (b.c.L > a.c.L ? b : a));
    t.open = !!pick; const max = pick ? Math.min(118, t.L * .45) : main.c.loop ? main.c.L * .4 : main.c.L * .5, load = (pick ? pick[0] : main).o.train || 'auto', c = consist(T, load, R, Math.max(CAR.tram[0], max)); t.cars = c.cars; t.len = c.len; t.v = 0; t.wait = 0; t.done = new Set();
    const r = pick ? pick[0] : main, dir = pick ? (pick[1] ? -1 : 1) : t.i % 2 ? -1 : 1, tr = r.T.rail.tracks, tt = tr.length > 1 ? tr[1] * dir : tr[0]; t.way = []; t.end = 0; t.stop = ''; const s0 = pick ? (pick[1] ? r.c.L : 0) : dir > 0 ? .5 : r.c.L - .5; this.cur = { r, s: s0, dir, t: tt }; t.next = this.cur; this.lay(t); t.h = pick ? .1 : Math.min(t.len + 2, t.end - 1); t.v = pick ? T.speed * .6 : 0;
  }
  /** Add the next stretch: up to a switch it takes, or to the end of the line. */
  lay(t) {
    const q = t.next; if (!q) return; const { r, dir, s } = q, L = r.c.L; let to = dir > 0 ? L : 0, nx = null;
    for (const w of this.sw.get(r) || []) { const d = (w.so - s) * dir; if (w.g === -dir && d > 1 && d < (to - s) * dir && this.R() < .55) { to = w.so; nx = { r: w.r, s: w.e ? w.r.c.L : 0, dir: w.e ? -1 : 1, t: q.t * (dir * (w.e ? -1 : 1)) }; } }
    if (!nx) { if (r.c.loop) nx = { r, s: dir > 0 ? 0 : L, dir, t: q.t }; else { const e = dir > 0 ? 1 : 0, m = (r.merge || []).find((v) => v.e === e && t.g.includes(v.o)); if (m) nx = { r: m.o, s: m.so, dir: m.g, t: q.t * dir * m.g }; else t.stop = edge(r, e) && t.open ? 'open' : 'buffer'; } }
    const l = Math.abs(to - s); if (l > .01) { t.way.push({ r, dir, a: s, b: to, t: q.t, d0: t.end }); t.end += l; } t.next = nx;
  }
  grow(t, d) { for (let i = 0; i < 9 && t.end < d && t.next; i++) this.lay(t); }
  /** Where distance d along the way is. */
  where(t, d, o) { const w = t.way; let i = w.length - 1; while (i > 0 && w[i].d0 > d) i--; const q = w[i], s = clamp(q.a + (d - q.d0) * q.dir, 0, q.r.c.L); at(q.r, s, o); const c = cantAt(q.r, s); o.x -= o.tz * q.t; o.z += o.tx * q.t; o.cant = c * q.dir; o.y += Math.abs(c) * (q.r.T.rail.gauge || 0); o.q = q; o.s = s; return o; }
  /** How far ahead of the front of a train a place on a line is; negative once passed, null if not on its way. */
  dist(t, r, s) { for (let i = t.way.length - 1; i >= 0; i--) { const q = t.way[i], d = (s - q.a) * q.dir; if (q.r === r && d >= -1 && d <= Math.abs(q.b - q.a) + 1) return q.d0 + d - t.h; } return null; }
  busy(r, s, before, after, not) { for (const t of this.l) if (t !== not) { const d = this.dist(t, r, s); if (d != null && d < before && d > -t.len - after) return true; } return false; }
  turn(t) { const W = t.way, T = t.end; t.way = W.slice().reverse().map((q) => ({ r: q.r, dir: -q.dir, a: q.b, b: q.a, t: q.t, d0: T - q.d0 - Math.abs(q.b - q.a) })); t.h = T - (t.h - t.len); const l = t.way[t.way.length - 1]; t.next = { r: l.r, s: l.b, dir: l.dir, t: l.t }; t.stop = ''; const L = l.r.c.L; if ((l.dir > 0 && l.b > L - .02) || (l.dir < 0 && l.b < .02)) { this.lay(t); } t.cars = t.cars.slice().reverse().map(([k, c, b]) => [k, c, b ? 0 : 1]); t.done.clear(); }
  step(t, dt) {
    const T = t.g[0].T; this.grow(t, t.h + 170); let v = T.speed * t.k; const q = this.where(t, t.h, A), vl = limits(q.q.r), dec = 1.7;
    v = Math.min(v, vl[clamp(Math.round(q.s / q.q.r.c.ds), 0, vl.length - 1)] * Math.max(1, t.k)); const brake = (d) => { v = Math.min(v, Math.sqrt(2 * dec * Math.max(0, d))); };
    if (t.wait > 0) { t.wait -= dt; t.v = 0; if (t.wait <= 0 && t.flip) { t.flip = false; this.turn(t); } return; }
    for (const w of t.way) { const z = w.r.sta, d1 = w.d0 + Math.abs(w.b - w.a); if (d1 < t.h - 2 || w.d0 > t.h + 170) continue;
      if (z && !(/box|tank|hopper|logcar/.test(t.cars[t.cars.length >> 1][0]))) { const key = w.r.id + ':' + w.d0.toFixed(0), s = w.dir > 0 ? Math.min(z.b, (z.a + z.b + t.len) / 2) : Math.max(z.a, (z.a + z.b - t.len) / 2), d = w.d0 + (s - w.a) * w.dir - t.h; if (!t.done.has(key) && d > -3 && (s - w.a) * w.dir > 0 && (s - w.b) * w.dir < 0) { brake(d - .4); if (d < 1.2) { t.done.add(key); t.wait = 6; t.v = 0; return; } } }
      for (const j of w.r.joins) if (j.o.T.rail && !t.g.includes(j.o)) { const d = w.d0 + (j.s - w.a) * w.dir - t.h; if (d < 9 || d > 130 || (j.s - w.a) * w.dir < 0 || (j.s - w.b) * w.dir > 0) continue; for (const o of this.l) if (o !== t) { const e = this.dist(o, j.o, j.so); if (e != null && e > -o.len - 8 && (e < 9 || (e < d && e < 60) || (e === d && o.id < t.id))) { brake(d - 14); break; } } } }
    if (t.stop === 'buffer') { const d = t.end - t.h - 5; brake(d); if (d < .8 && t.v < .8) { t.wait = 5; t.flip = true; t.v = 0; return; } }
    t.v += clamp(v - t.v, -4.5 * dt, 1.5 * Math.max(1, t.k) * dt); if (t.v < .25 && v > .3) t.v = .25; t.h += t.v * dt; if (t.stop === 'open') { if (t.h - t.len > t.end + 30) { t.out = (t.out || 0) + dt; if (t.out > 2.5 || t.ride) { t.out = 0; const k = t.k; this.start(t); t.k = k; } } }
    while (t.way.length > 1 && t.way[1].d0 < t.h - t.len - 40) t.way.shift();
  }
  puff(x, y, z, dark, big) { const p = this.puffs[this.pi = (this.pi + 1) % this.N]; p.a = 0; p.x = x; p.y = y; p.z = z; p.d = dark; p.b = big; }
  update(dt, cam, frustum, see) {
    const w = this.w, P = w.pools, cnt = {}, eye = cam.position; for (const t of this.l) { this.step(t, dt); for (const c of t.cars) cnt[c[0]] = (cnt[c[0]] || 0) + 1; } if (cnt.steam) cnt.rod = cnt.steam; const n = {}; for (const k in cnt) { w.pool('t_' + k, cnt[k]); n[k] = 0; }
    let lamps = 0; for (const t of this.l) {
      let d = t.h; for (let i = 0; i < t.cars.length; i++) {
        const [k, col, back] = t.cars[i], I = CAR[k], wb = I[1], c = d - I[0] / 2; d -= I[0]; if (c - wb < 0 || (t.stop === 'open' && c + wb > t.end)) continue; const f = this.where(t, c + wb, F), g = this.where(t, c - wb, K); let dx = f.x - g.x, dy = f.y - g.y, dz = f.z - g.z; const l = Math.hypot(dx, dy, dz); if (l < .1) continue; const X = (f.x + g.x) / 2, Y = (f.y + g.y) / 2, Z = (f.z + g.z) / 2, far = Math.hypot(X - eye.x, Y - eye.y, Z - eye.z); if (far > see || !w.wasReady(f.q.r, f.s)) continue; const s = back ? -1 : 1; dx *= s / l; dy *= s / l; dz *= s / l; const h = Math.hypot(dx, dz) || 1; let rx = -dz / h, rz = dx / h, ux = -dy * dx / h, uy = h, uz = -dy * dz / h; const ca = (f.cant + g.cant) / 2 * s; const ry = ca, px = ux - rx * ca, pz = uz - rz * ca;
        const e = t.stop === 'open' ? Math.min(c - wb, t.end - c - wb) : t.open ? c - wb : 9, sc = clamp(e / 3 + .3, .02, 1), out = (id, ox, oy, cl) => { const Q = P['t_' + id], m = Q.iM.array, q = n[id]++, o = q * 16, z = Q.iC.array; m[o] = dx * sc; m[o + 1] = dy * sc; m[o + 2] = dz * sc; m[o + 3] = 0; m[o + 4] = px * sc; m[o + 5] = uy * sc; m[o + 6] = pz * sc; m[o + 7] = 0; m[o + 8] = rx * sc; m[o + 9] = ry * sc; m[o + 10] = rz * sc; m[o + 11] = 0; m[o + 12] = X + dx * ox; m[o + 13] = Y + oy + dy * ox; m[o + 14] = Z + dz * ox; m[o + 15] = 1; z[q * 4] = cl[0]; z[q * 4 + 1] = cl[1]; z[q * 4 + 2] = cl[2]; z[q * 4 + 3] = -9; };
        out(k, 0, 0, col); if (k === 'steam') { const a = -t.h / .8 * s; out('rod', -.4 + Math.cos(a) * .34, .8 + Math.sin(a) * .34, col); }
        if (I[2] && far < 420) { t.pt = (t.pt || 0) - dt; if (t.pt <= 0 && f.q.r.tn.every((q) => f.s < q.a || f.s > q.b)) { const st = I[2] === 'steam'; t.pt = st ? clamp(1.5 / (t.v + .6), .11, .7) : .3; if (st || t.v > .5) this.puff(X + dx * I[3], Y + I[4], Z + dz * I[3], st ? 0 : 1, st ? 1 : .55); } }
        if (i === 0 && lamps < 3 && far < 500) { const q = this.lit[lamps++]; q.p.set(f.x + dx * s * 3, f.y + 2, f.z + dz * s * 3, 1); q.d.set(dx * s, dy * s - .06, dz * s).normalize(); }
      } }
    for (const q of this.lit.slice(lamps)) q.p.w = 0; for (const k in P) if (k.startsWith('t_') && !/arm|glow/.test(k)) { const q = P[k]; if (q.mesh) w.send(q, n[k.slice(2)] || 0); }
    this.side(dt, eye); this.smoke(dt);
  }
  /** Gates, their lamps, and signals. */
  side(dt, eye) {
    const w = this.w; let g = 0, l = 0; const G = [], S = []; for (const r of w.routes) { if (r.gates) for (const q of r.gates) { q.shut = this.busy(r, q.s, clamp(r.T.speed * 5.5, 34, 150), 4); q.a = clamp((q.a || 0) + (q.shut ? dt : -dt) * .55, 0, 1); if (Math.hypot(q.x - eye.x, q.z - eye.z) < 380) G.push(q); } if (r.sigs) for (const q of r.sigs) if (Math.hypot(q.x - eye.x, q.z - eye.z) < 380) S.push([r, q]); } if (!G.length && !S.length) { for (const k of ['t_arm', 't_glow']) if (w.pools[k].mesh) w.send(w.pools[k], 0); return; }
    const pa = w.pool('t_arm', G.length + 1), pg = w.pool('t_glow', G.length * 2 + S.length + 1), m = pa.iM.array, c = pa.iC.array, set = (x, y, z, X, Z, R, col) => { const o = l * 16, M = pg.iM.array, C = pg.iC.array; M[o] = X[0]; M[o + 1] = 0; M[o + 2] = X[1]; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = 1; M[o + 6] = 0; M[o + 7] = 0; M[o + 8] = Z[0]; M[o + 9] = 0; M[o + 10] = Z[1]; M[o + 11] = 0; M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1; C[l * 4] = col[0]; C[l * 4 + 1] = col[1]; C[l * 4 + 2] = col[2]; C[l * 4 + 3] = -9; l++; };
    for (const q of G) { const e = q.a * q.a * (3 - 2 * q.a), an = mix(1.42, 0, e), cs = Math.cos(an) * q.len, sn = Math.sin(an) * q.len, o = g * 16; m[o] = q.X[0]; m[o + 1] = 0; m[o + 2] = q.X[1]; m[o + 3] = 0; m[o + 4] = -q.Z[0] * Math.sin(an); m[o + 5] = Math.cos(an); m[o + 6] = -q.Z[1] * Math.sin(an); m[o + 7] = 0; m[o + 8] = q.Z[0] * cs; m[o + 9] = sn; m[o + 10] = q.Z[1] * cs; m[o + 11] = 0; m[o + 12] = q.x + q.Z[0] * .22; m[o + 13] = q.y + 1.05; m[o + 14] = q.z + q.Z[1] * .22; m[o + 15] = 1; for (let i = 0; i < 3; i++) c[g * 4 + i] = 1; c[g * 4 + 3] = -9; g++; const on = Math.floor(w.time * 1.8) % 2; for (const s of [0, 1]) { const f = q.shut && on === s ? 2.2 : .06, z = s ? .3 : -.3; set(q.x - q.X[0] * .15 + q.Z[0] * z, q.y + 2.47, q.z - q.X[1] * .15 + q.Z[1] * z, q.X, q.Z, 1, [f, f * .05, f * .03]); } }
    for (const [r, q] of S) { const red = this.busy(r, q.s + q.dir * 110, 118, 0) || this.busy(r, q.s + q.dir * 40, 5, 40); set(q.x - q.X[0] * .13, q.y + (red ? 4.4 : 3.8), q.z - q.X[1] * .13, q.X, q.Z, 1, red ? [2, .08, .04] : [.1, 1.9, .5]); } w.send(pa, g); w.send(pg, l);
  }
  closed(r, s, by) { return (r.gates || []).some((q) => q.shut && q.oid === by && Math.abs(q.s - s) < 4); }
  smoke(dt) { let n = 0; const a = this.pp.array, b = this.pq.array; for (const p of this.puffs) { if (p.a >= 1) continue; p.a += dt / (p.d ? 1.6 : 3.4); if (p.a >= 1) continue; p.y += dt * mix(2.6, .7, p.a); p.x += dt * .7; p.z += dt * .35; a[n * 4] = p.x; a[n * 4 + 1] = p.y; a[n * 4 + 2] = p.z; a[n * 4 + 3] = (.35 + p.a * 2) * p.b; b[n * 2] = p.a; b[n * 2 + 1] = p.d; n++; } this.sm.geometry.instanceCount = n; this.sm.visible = n > 0; if (n) { this.pp.needsUpdate = true; this.pq.needsUpdate = true; } }
}
