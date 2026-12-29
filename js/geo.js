// Solid shapes. Uses the building generator's mesh builder, then hangs the result on this app's picture layers.
import * as THREE from 'three';
import { Mesh, TAU } from '../vendor/building-generator/js/core/mesh.js';
import { LAYERS, L } from './layers.js';
export { TAU };
const lin = (c) => c.map((v) => Math.pow(Math.max(0, v), 2.2));
/** A material: picture layer, colour (sRGB 0..1, null keeps the picture's own), roughness, metal, glow, metres per tile. */
export const mat = (layer, col = null, ro = .8, me = 0, glow = 0, tile = null) => { const i = layer ? L[layer] : -1, l = i >= 0 ? LAYERS[i] : null, c = col ? lin(col) : null; return { i, ro, me, glow, tile: tile || (l ? l[2] : [1, 1]), c: !l ? c || [1, 1, 1] : c ? c.map((v, k) => Math.min(6, v / Math.max(.012, l[3][k]))) : [1, 1, 1] }; };

/* what the generator's material recipes look like here */
const LIB = { cobble: 'cobble', slate: 'shingle', roof: 'shingle', thatch: 'mulch', mosscarpet: 'meadow', rockface: 'rock', bark: 'bark', gravel: 'ballast', dirt: 'dirt', slabs: 'slabs', mossycliff: 'rock', cliff: 'rock', meadow: 'meadow' };
export function matOf(s) {
  const P = s.P || {}, c = P.col || (P.wall && P.wall.col) || null;
  switch (s.def) {
    case 'steel': return s.wire ? mat(null, c || [.13, .13, .14], .5, .4) : mat('steel', c, .45, (P.m || 0) > .4 ? .55 : .1);
    case 'paint': return mat('steel', c, .5, (P.m || 0) > .4 ? .5 : 0, 0, [1.7, 1.7]);
    case 'wood': return mat(P.kind === 'plank' ? 'deck' : 'timber', c, .86, 0, 0, P.kind === 'plank' ? [1, 1] : [.9, 1.8]);
    case 'conc': return mat('concrete', c, .9, 0, 0, [2.4, 2.4]);
    case 'glow': return mat(null, c, .6, 0, 1);
    case 'cut': return mat('steel', c, .5, .3);
    case 'roofing': return mat('concrete', c, .9);
    case 'elev': { const k = P.wall ? P.wall.kind : 'plain'; return k === 'stone' ? mat('ashlar', c, .9, 0, 0, [1.9, 1.9]) : k === 'batten' ? mat('timber', c, .85, 0, 0, [1.2, 2.4]) : k === 'metal' ? mat('steel', c, .5, .3) : mat('concrete', c, .88, 0, 0, [2.4, 2.4]); }
    default: return LIB[s.def] ? mat(LIB[s.def], s.def === 'roof' ? [.62, .26, .16] : null, .88, 0, 0, null) : mat('concrete', c || [.6, .6, .6]);
  }
}

/** The generator's builder with real bars and lattices in place of its cut-out cards. */
export class Kit extends Mesh {
  constructor(lod = 0) { super(lod); this.leaf = []; }
  /* m.use('name', material): adds a material of this app under a slot name */
  use(name, m) { if (!this.mats[name]) this.mats[name] = { def: 'own', own: m, tile: [1, 1] }; return name; }
  card(slot, a, b, y0, y1, yb0 = y0) {
    const s = this.mats[slot], k = (s.P && s.P.kind) || 'rail', l = Math.hypot(b[0] - a[0], b[1] - a[1]), h = y1 - y0, p = (t, y) => [a[0] + (b[0] - a[0]) * t, y0 + (yb0 - y0) * t + y, a[1] + (b[1] - a[1]) * t];
    if (k === 'truss') { const n = Math.max(1, Math.round(l / h)); for (let i = 0; i < n; i++) { this.beam(slot, p(i / n, 0), p((i + 1) / n, h), .16, 'tri'); this.beam(slot, p(i / n, h), p((i + 1) / n, 0), .16, 'tri'); } return; }
    const n = Math.max(1, Math.round(l / 2.2)); for (let i = 0; i <= n; i++) this.beam(slot, p(i / n, 0), p(i / n, h), .07, 'tri'); for (const y of [h, h * .66, h * .34]) this.beam(slot, p(0, y), p(1, y), y === h ? .08 : .045, 'tri');
  }
}
const own = (s) => s.own || matOf(s);

/** Everything a Kit holds as flat arrays: position, normal, uv, aM, aC, index. */
export function flat(kit, drop = null) {
  const r = kit.finish(), out = { p: [], n: [], u: [], m: [], c: [], i: [] };
  for (const q of r.parts) { if (drop && drop(q.slot)) continue; const s = r.mats[q.slot], M = own(s), k = [s.tile[0] / M.tile[0], s.tile[1] / M.tile[1]], b = out.p.length / 3, n = q.position.length / 3; for (let a = 0; a < n; a++) { out.p.push(q.position[a * 3], q.position[a * 3 + 1], q.position[a * 3 + 2]); out.n.push(q.normal[a * 3], q.normal[a * 3 + 1], q.normal[a * 3 + 2]); out.u.push(q.uv[a * 2] * k[0], q.uv[a * 2 + 1] * k[1]); out.m.push(M.i, M.ro, M.me, M.glow); out.c.push(...M.c); } for (const a of q.index) out.i.push(a + b); }
  return out;
}
export function geometry(f, inst = false) {
  const g = inst ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(), n = f.p.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(f.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(f.n), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(f.u), 2)); g.setAttribute('aM', new THREE.BufferAttribute(new Float32Array(f.m), 4)); g.setAttribute('aC', new THREE.BufferAttribute(new Float32Array(f.c), 3)); g.setAttribute('aX', new THREE.BufferAttribute(f.x ? new Float32Array(f.x) : new Float32Array(n), 1)); g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(f.i), 1) : new THREE.BufferAttribute(new Uint16Array(f.i), 1)); return g;
}

/** Cut long triangles into slices along x, keep what lies between x0 and x1, then move every corner through fn(x, y, z) -> [X, Y, Z, dirX, dirZ]. */
export function bend(f, x0, x1, step, fn, into, sOf) {
  const V = (a) => { const i = a * 3, j = a * 2, k = a * 4; return [f.p[i], f.p[i + 1], f.p[i + 2], f.n[i], f.n[i + 1], f.n[i + 2], f.u[j], f.u[j + 1], f.m[k], f.m[k + 1], f.m[k + 2], f.m[k + 3], f.c[i], f.c[i + 1], f.c[i + 2]]; }, lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const clip = (P, x, keep) => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], A = (a[0] - x) * keep >= 0, B = (b[0] - x) * keep >= 0; if (A) o.push(a); if (A !== B) o.push(lerp(a, b, (x - a[0]) / (b[0] - a[0]))); } return o; };
  const add = (P) => { const b = into.p.length / 3; for (const v of P) { const w = fn(v[0], v[1], v[2]), l = Math.hypot(v[3], v[4], v[5]) || 1, a = v[3] / l, u = v[4] / l, z = v[5] / l; into.p.push(w[0], w[1], w[2]); into.n.push(w[3] * a - w[4] * z, u, w[4] * a + w[3] * z); into.u.push(v[6], v[7]); into.m.push(v[8], v[9], v[10], v[11]); into.c.push(v[12], v[13], v[14]); into.x.push(sOf(v[0])); } for (let i = 2; i < P.length; i++) into.i.push(b, b + i - 1, b + i); };
  for (let i = 0; i < f.i.length; i += 3) { let P = [V(f.i[i]), V(f.i[i + 1]), V(f.i[i + 2])]; let a = Math.min(P[0][0], P[1][0], P[2][0]), b = Math.max(P[0][0], P[1][0], P[2][0]); if (b < x0 || a > x1) continue; if (a < x0) { P = clip(P, x0, 1); a = x0; } if (b > x1) { P = clip(P, x1, -1); b = x1; } if (P.length < 3) continue; if (b - a <= step * 1.3) { add(P); continue; } const n = Math.ceil((b - a) / step); let rest = P; for (let k = 1; k < n; k++) { const x = a + (b - a) * k / n, q = clip(rest, x, -1); if (q.length > 2) add(q); rest = clip(rest, x, 1); if (rest.length < 3) break; } if (rest.length > 2) add(rest); }
}
export const empty = () => ({ p: [], n: [], u: [], m: [], c: [], i: [], x: [] });
