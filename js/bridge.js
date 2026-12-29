// Bridges, made by the building generator (vendor/building-generator) and then bent along the route.
// Each style returns a straight bridge along x, L long, whose road surface lies at height "deck".
import { rect, TAU } from '../vendor/building-generator/js/core/mesh.js';
import { arches, parapets, stoneSet, timb, planks, latticeRail, stoneSuspension, steelArch, mastBridge, motorway, covered, ropeBridge, logBridge, gardenBridge } from '../vendor/building-generator/js/core/bridges.js';
import { TONE } from '../vendor/building-generator/js/core/style.js';
import { Kit, flat, bend, mat } from './geo.js';
import { at } from './route.js';
import { clamp } from './util.js';

export const BRIDGES = [['auto', 'Best fit'], ['girder', 'Concrete'], ['stone', 'Stone arches'], ['arch', 'Steel arch'], ['mast', 'Cable-stayed'], ['suspension', 'Suspension'], ['covered', 'Covered'], ['trestle', 'Timber trestle'], ['iron', 'Iron lattice'], ['timber', 'Timber'], ['rope', 'Rope'], ['garden', 'Red garden']];
const LAND = /^(grass2|rock|water|waterf|waterp|trunk|leaf|lily|bloom|deck|cob|dirt|deck2|street|loco|brass|truck|ironw|hull|railst|sleeper|ballast)$/;

/** Does this style suit a bridge this long, high and wide? */
function fits(id, L, H, W, T) {
  switch (id) {
    case 'log': return L < 11 && W < 5 && H < 6; case 'garden': return L < 24 && H < 3.2 && W < 5; case 'rope': return W < 2.6 && L > 12 && H > 3.4; case 'covered': return L > 13 && L < 70 && W < 9; case 'stone': case 'viaduct': case 'aqueduct': return H < 34 && L > 7; case 'arch': return L > 58 && H > 11; case 'mast': return L > 95; case 'mastFoot': return L > 40; case 'trestle': return H < 46; case 'iron': return L > 22; case 'suspension': return L > 120; case 'girder': return true;
  } return true;
}
export function choose(r, q) {
  const T = r.T, W = r.S.deck * 2; if (r.o.bridge !== 'auto') return r.o.bridge; const L = q.len, H = q.h;
  if (T.group === 'path') { for (const id of T.bridge) if (fits(id, L, H, W, T)) return id; return 'timber'; }
  if (T.rail) { if (T.id === 'rail' || T.id === 'narrow') return H < 34 && (r.seed % 3 || L < 40) ? 'trestle' : L > 40 ? 'iron' : 'trestle'; for (const id of T.bridge) if (fits(id, L, H, W, T)) return id; return 'girder'; }
  if (T.id === 'highway' || T.id === 'race' || T.id === 'runway') return L > 150 && H < 30 && H > 7 && r.seed % 2 ? 'mast' : fits('arch', L, H, W, T) && H > 20 && L < 240 ? 'arch' : 'girder';
  if (['road', 'concrete', 'broken'].includes(T.id) && fits('arch', L, H, W, T) && H > 13 && L < 220) return 'arch';
  for (const id of T.bridge) if (fits(id, L, H, W, T)) return id; return W < 6 ? 'timber' : 'girder';
}
/** True where the bridge brings its own deck, so the route's surface stops at the bank. */
export const ownDeck = (id, T) => id === 'rope' || (id === 'garden' && T.group === 'path') || ((id === 'log' || id === 'timber' || id === 'covered') && !!(T.deck || T.group === 'path'));

/* posts, beams and planks with a handrail, over any length. g(x): height of the ground */
function timber(m, L, W, H, g, seed, o = {}) {
  const heavy = W > 2.6; timb(m, o.col || [.41, .35, .28]); planks(m, o.plank || [.50, .43, .34]); const bay = heavy ? 5 : 3.6, n = Math.max(1, Math.round(L / bay)), t = heavy ? .3 : .17, y = H - .07;
  for (let i = 0; i <= n; i++) { const x = -L / 2 + L * i / n, w = W / 2 - .1, base = Math.min(g(x), y - .5) - .6; m.box('timb', x, y - .28 - t, 0, t * 1.1, t, W + .3, { bottom: 'timb' }); const legs = heavy && W > 4 ? [-w, 0, w] : [-w, w]; for (const z of legs) m.beam('timb', [x, base, z * (1 + Math.min(.35, (y - base) * .02))], [x, y - .3, z], t, 'box'); const h = y - base; if (h > 2.6) { const k = Math.max(1, Math.round(h / 4.5)); for (let q = 0; q < k; q++) { const a = base + .8 + (h - 1.2) * q / k, b = base + .8 + (h - 1.2) * (q + 1) / k; m.beam('timb', [x + t * .6, a, -w], [x + t * .6, b, w], t * .55, 'tri'); m.beam('timb', [x - t * .6, a, w], [x - t * .6, b, -w], t * .55, 'tri'); if (q) m.beam('timb', [x, a, -w], [x, a, w], t * .8, 'tri'); } } }
  for (const z of heavy ? [-W * .36, 0, W * .36] : [-W * .34, W * .34]) m.box('timb', 0, y - .28, z, L, .24, t * .9, { bottom: 'timb' });
  const k = Math.round(L / (heavy ? .3 : .24)); for (let i = 0; i < k; i++) m.box('plank', -L / 2 + (i + .5) * L / k, y - .04, 0, L / k * .92, .11, W + .16, { bottom: 'plank' });
  if (o.rail !== false) for (const s of [-1, 1]) { const np = Math.max(2, Math.round(L / 1.8)); for (let i = 0; i <= np; i++) { const x = -L / 2 + L * i / np; m.beam('timb', [x, y - .3, s * (W / 2 + .1)], [x, y + 1.05, s * (W / 2 + .1)], .1, 'box'); } for (const [h, w] of [[1.06, .13], [.55, .07]]) m.beam('timb', [-L / 2, y + h, s * (W / 2 + .1)], [L / 2, y + h, s * (W / 2 + .1)], w, 'box'); if (heavy) m.beam('timb', [-L / 2, y + .14, s * (W / 2 - .1)], [L / 2, y + .14, s * (W / 2 - .1)], .19, 'box'); }
}
/* tall timber bents with sway bracing, standing on the real ground: the generator's railway trestle, with its feet let down to g(x) */
function trestle(m, L, H, W, g) {
  timb(m, [.27, .20, .15]); planks(m); const n = Math.max(2, Math.round(L / 5.4)), b = L / n, half = (y) => W * .36 + (H - y) * .16;
  for (let i = 0; i <= n; i++) { const x = -L / 2 + i * b, y1 = H - .9, G = Math.min(g(x), y1 - .4); m.box('timb', x, y1, 0, .6, .5, W + .6, { bottom: 'timb' }); for (const s of [-1, 1]) { m.beam('timb', [x, G - .8, s * half(G)], [x, y1, s * half(y1)], .42, 'box'); m.beam('timb', [x, G - .8, s * half(G) * .4], [x, y1, s * half(y1) * .4], .36, 'box'); }
    for (let k = 0; ; k++) { const a = H - 1 - k * 6, c = Math.max(G, a - 6); if (a < G + 1) break; m.beam('timb', [x + .2, a, -half(a)], [x + .2, a, half(a)], .3, 'box'); m.beam('timb', [x + .26, a, -half(a)], [x + .26, c, half(c)], .22, 'tri'); m.beam('timb', [x - .26, a, half(a)], [x - .26, c, -half(c)], .22, 'tri'); if (i < n) { const G2 = g(x + b); if (a > G2 + .6) for (const s of [-1, 1]) { m.beam('timb', [x, a, s * half(a)], [x + b, a, s * half(a)], .26, 'tri'); if (c > G2) m.beam('timb', [x, a, s * half(a)], [x + b, c, s * half(c)], .18, 'tri'); } } } }
  for (const z of [-W * .22, W * .22]) m.box('timb', 0, H - .45, z, L, .5, .5, { bottom: 'timb' }); const k = Math.round(L / .62); for (let i = 0; i < k; i++) m.box('timb', -L / 2 + (i + .5) * L / k, H, 0, .28, .2, W * .72, { bottom: 'timb' });
  for (const s of [-1, 1]) { m.box('plank', 0, H + .02, s * W * .46, L, .08, .8, { bottom: 'timb' }); const np = Math.round(L / 2.7); for (let i = 0; i <= np; i++) m.beam('timb', [-L / 2 + L * i / np, H, s * W * .54], [-L / 2 + L * i / np, H + 1.15, s * W * .54], .1, 'tri'); m.beam('timb', [-L / 2, H + 1.12, s * W * .54], [L / 2, H + 1.12, s * W * .54], .1, 'box'); }
}
/* stone arches as many as it takes, piers down past the ground */
function viaduct(m, L, W, H, seed, tone, plainTop) {
  m.inside = 'solid'; stoneSet(m, TONE[tone], seed, .5); const s0 = clamp(H * .95, 5, 17), n = Math.max(1, Math.round(L / (s0 * 1.28))), cell = L / n, pw = cell * (n > 1 ? .22 : .16), s = cell - pw, r = s / 2, top = H - (H < 6 ? .55 : 1.15), rise = Math.min(r, Math.max(.8, top - .5)), spring = Math.max(.2, top - rise), sp = Array.from({ length: n }, (_, i) => [-L / 2 + cell * (i + .5), r, spring, rise]);
  arches(m, sp, -L / 2 - .5, L / 2 + .5, W, () => H, { ring: clamp(s * .06, .35, .8), hull: false, pier: (x, w) => { if (spring > 3) for (const e of [-1, 1]) m.box('trim', x, spring - .35, e * W / 2, w + .5, .35, .5, { bottom: 'trim' }); if (H < 14) for (const e of [1, -1]) { const h = spring + rise * .3, z = e * W / 2, p = [[x - w / 2, z], [x, z + e * w * .7], [x + w / 2, z]]; if (e < 0) p.reverse(); for (let i = 0; i < 2; i++) { m.wall('stone', p[i], p[i + 1], -3, h); m.poly('trim', [[p[i][0], h, p[i][1]], [p[i + 1][0], h, p[i + 1][1]], [x, h + w * .6, z]], [[0, 0], [1, 0], [.5, 1]]); } } } });
  for (const q of [...sp.slice(0, -1).map((v) => v[0] + cell / 2), -L / 2 - .2, L / 2 + .2]) m.box('stone', q, -9, 0, pw, 9.3, W); m.box('trim', 0, H - .28, 0, L + 1, .28, W + .34, { bottom: 'trim' }); parapets(m, 'stone', -L / 2 - .5, L / 2 + .5, W, () => H, plainTop ? .55 : .95, .34, Math.max(2, Math.round(L / 6)));
  for (const e of [-1, 1]) for (const z of [-1, 1]) m.box('trim', e * (L / 2 + .4), H - .3, z * (W / 2 - .15), .8, plainTop ? 1.1 : 1.55, .8);
}

/* two A-shaped towers astride the road, with a fan of cables to both edges */
function cableStayed(m, L, W, H) {
  m.mat('tower', { def: 'conc', P: { col: [.80, .80, .78] }, tile: [4.8, 4.8] }); m.mat('stay', { def: 'steel', wire: true, P: { col: [.78, .80, .82], m: .3 }, tile: [1, 1] }); m.mat('conc', { def: 'conc', P: { col: [.66, .66, .64] }, tile: [4.8, 4.8] }); m.mat('rl', { def: 'steel', P: { col: [.62, .65, .68], m: .5 }, tile: [1, 1] });
  const X = L * .27, T = clamp(L * .23, 16, 62), w = W / 2 + 1.9, t = clamp(W * .075, .9, 2), top = H + T, e = W / 2 + .25; m.box('conc', 0, H - 1.7, 0, L, 1.5, W * .52, { bottom: 'conc' }); m.box('conc', 0, H - .62, 0, L, .55, W + 1, { bottom: 'conc' }); for (const s of [-1, 1]) { m.box('conc', 0, H - .1, s * e, L, .5, .3); const n = Math.round(L / 3); for (let i = 0; i <= n; i++) m.beam('rl', [-L / 2 + L * i / n, H + .3, s * e], [-L / 2 + L * i / n, H + 1.3, s * e], .07, 'tri'); for (const h of [.72, 1.02, 1.32]) m.beam('rl', [-L / 2, H + h, s * e], [L / 2, H + h, s * e], .06, 'tri'); }
  for (const x of [-X, X]) { for (const s of [-1, 1]) { m.beam('tower', [x, -1, s * (w + 1.2)], [x, H + T * .58, s * w * .52], t, 'box', [1, 0, 0]); m.beam('tower', [x, H + T * .56, s * w * .53], [x, top, s * t * .55], t * .9, 'box', [1, 0, 0]); } m.box('tower', x, H - 3.1, 0, t * 1.1, 1.4, w * 2, { bottom: 'tower' }); m.box('tower', x, H + T * .56, 0, t * .9, 1.1, w * 1.05, { bottom: 'tower' }); m.box('tower', x, top - T * .3, 0, t, T * .32, t * 1.3); m.box('tower', x, -1, 0, t * 3.4, 2.4, w * 2 + 6);
    const n = Math.max(4, Math.round(X / 9)); for (const d of [-1, 1]) for (let i = 1; i <= n; i++) { const r = d * (x < 0 ? -1 : 1) > 0 ? L / 2 - X - 1 : X - 2, a = d * r * i / n, h = top - 1 - (n - i) * T * .26 / n; for (const s of [-1, 1]) m.beam('stay', [x, h, s * t * .5], [x + a, H + .2, s * e], .15, 'tri'); } }
}

/** Build the bridge q = {a, b, h} of route r into "into", already bent along the line. Returns the style used. */
export function buildBridge(r, q, land, into, lod = 0) {
  const T = r.T, id = choose(r, q), L = q.b - q.a, W = r.S.deck * 2, H = q.h + 1.2, mid = (q.a + q.b) / 2, m = new Kit(lod), seed = r.seed, p0 = {}; let deck = H, lim = L / 2 + 1.5, W1 = 1;
  const gx = (x) => { const p = at(r, mid + x, p0); return H + land.height(p.x, p.z) - p.y; };
  if (id === 'girder') { const n = Math.max(1, Math.round(L / (H > 22 ? 44 : 31))); motorway(m, { spans: n, span: L / n, height: H, width: W, cars: 0, decks: 'one', piers: H > 15 ? 'blade' : W > 12 ? 'round' : 'vee', haunch: 'yes', under: 'none', tone: 'concrete', lamps: 'no' }, seed); if (W > 14 && n > 1) for (let i = 1; i < n; i++) for (const z of [-1, 1]) m.box('conc', -L / 2 + i * L / n, H - 2.6, z * W * .3, 1.6, 1.4, W * .3, { bottom: 'conc' }); }
  else if (id === 'arch') { const S = L * .94, rise = clamp((H - S * .04 - 6) / S, .12, .3), thr = H < S * .12 + S * .04 + 7; const P = { span: S, rise: thr ? .19 : rise, deck: H, width: W, cars: 0, kind: thr ? 'through' : 'deck', truss: 'yes', towers: 'no', color: ['grey', 'green', 'red', 'blue'][seed % 4], rust: .15 }; steelArch(m, P, seed); const y0 = thr ? 0 : Math.max(1, H - S * P.rise - 4); deck = thr ? H : Math.max(H, y0 + S * P.rise + S * .04 + 2.6); }
  else if ((id === 'mast' || id === 'mastFoot') && T.group !== 'path') cableStayed(m, L, W, H);
  else if (id === 'mast' || id === 'mastFoot') { const foot = true; mastBridge(m, { span: L * .94, height: clamp(L * .52, 18, 120), lean: 24, pos: .1, cables: Math.round(clamp(L / 9, 6, 22)), deck: H, width: W, curve: 0, cars: 0, use: foot ? 'foot' : 'road', color: 'white', back: 'yes' }, seed); }
  else if (id === 'suspension') { const S = L / 1.84; stoneSuspension(m, { span: S, width: W, deck: H, cars: 0, rust: .15, wear: .5, tone: 'limestone', color: 'grey', walk: 'no', stays: S > 90 ? 'yes' : 'no', water: 'no' }, seed); }
  else if (id === 'covered') covered(m, { length: L, width: W + .7, deck: H, piers: Math.max(0, Math.round(L / 20) - 1), color: ['red', 'white', 'brown'][seed % 3], roof: 'slate', windows: 'yes', wear: .5 }, seed);
  else if (id === 'trestle') { trestle(m, L, H - (T.rail ? .39 : .22), Math.max(W, 4.6), (x) => gx(x)); deck = H; }
  else if (id === 'iron') { const n = Math.max(1, Math.round(L / 34)), k = W / 5.7; latticeRail(m, { spans: n, span: L / n, height: H - (T.rail ? .4 : .05), depth: clamp(L / n * .14, 2.2, 5.5), color: ['green', 'grey', 'red', 'black'][seed % 4], piers: H > 17 ? 'iron' : 'stone', track: 'top', tone: 'sand', train: 'no', rust: .2 }, seed); W1 = Math.max(1, k); planks(m, [.36, .31, .26]); m.box('plank', 0, H - (T.rail ? .4 : .05) - .01, 0, L, .05, 5.3); }
  else if (id === 'rope') { ropeBridge(m, { span: L, drop: H, width: Math.max(1.1, W), sag: .3, broken: .05, gate: 'yes', river: 'no' }, seed); lim = L / 2 + 6; }
  else if (id === 'garden' && L < 26 && H < 4.6) { gardenBridge(m, { length: L, width: W + .5, rise: clamp(L * .085, .3, 1.3), color: 'red', lilies: 'no', lanterns: 'no', wear: .4 }, seed); deck = .5; for (const z of [-1, 1]) for (let i = 1; i < 4; i++) { const x = -L / 2 + L * i / 4; m.beam('woodr', [x, -H, z * W * .4], [x, .4, z * W * .4], .24, 'box'); } }
  else if (id === 'garden') { timber(m, L, W, H, gx, seed, { col: [.66, .13, .06] }); }
  else if (id === 'log' && L < 12) { logBridge(m, { span: L - .6, width: W + .2, height: H, kind: 'planked', rail: 'yes' }, seed); lim = L / 2 + 1.7; }
  else if (id === 'stone' || id === 'viaduct' || id === 'aqueduct') { viaduct(m, L, W + .9, H, seed, T.rail ? 'sand' : seed % 2 ? 'limestone' : 'sand', !!T.rail); lim = L / 2 + 1.2; }
  else timber(m, L, W, H, gx, seed);
  if (T.rail && id === 'trestle') { /* its own sleepers carry the rails */ }
  if (!T.rail && !ownDeck(id, T)) deck += .13; const f = flat(m, (s) => LAND.test(s)), P = {}, yr = T.rail && id !== 'trestle' && id !== 'iron' ? -.55 : 0;
  bend(f, -lim, lim, 3.5, (x, y, z) => { const s = mid + x, p = at(r, s, P), over = s < 0 ? s : s > r.c.L ? s - r.c.L : 0; return [p.x - p.tz * z * W1 + p.tx * over, p.y + y - deck + yr, p.z + p.tx * z * W1 + p.tz * over, p.tx, p.tz]; }, into, (x) => mid + x);
  return id;
}
