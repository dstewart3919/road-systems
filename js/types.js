// Every kind of route, as data. Sizes in metres.
//
//   w, wr      width of the running surface: usual, [least, most]
//   grade, R   steepest slope, tightest bend        vs   length over which hills are rounded off
//   fill, cut  bank or cutting deeper than this becomes a bridge or a tunnel
//   rank       who stays whole at a junction        clear  headroom something crossing above must leave
//   bands      the surface from the centre outward, one side; the other side mirrors it
//   verge, ditch   levelled strip and drain beyond the surface, shaped into the height map
//   lines(h)   painted lines for a half width h: [offset, half width, dash, period], yellow if the half width is negative
//   ext, props     things running along the route and things standing beside it (built in build.js)
//   bridge     bridge styles that suit it, small spans first (bridge.js)
import { L } from './layers.js';

/* one band: width, texture, and options
   y  height at its outer edge   y0 height at its inner edge (a step)   f, a  how soft and how ragged its outer edge is
   k  kind: 1 paved lanes, 2 footway, 3 shoulder, 4 loose ground, 5 striped kerb, 6 grass, 7 stone bed
   tl metres per tile; world: laid in world space (loose stuff), otherwise it follows the route; turn: quarter turn; tint */
const b = (w, m, o = {}) => ({ w, m, y: 0, f: 0, a: 0, k: 0, tint: [1, 1, 1], ...o });
const LOOSE = { world: true };
const W2 = (k) => (W) => W / 2 * k;
const HALF_ = (W) => W / 2;

const twoLane = (h) => [[-.16, -.055, 0, 1], [.16, -.055, 3, 9], [h - .3, .06, 0, 1], [-h + .3, .06, 0, 1]];
const lanesOf = (W) => Math.max(1, Math.round((W / 2 - 4.4) / 3.6));

const ROADS = [
  { id: 'highway', name: 'Highway', blurb: 'Divided lanes, hard shoulders, crash barriers and overhead signs. Bridges over anything it meets.', w: 23.2, wr: [16, 38], grade: .055, R: 75, vs: 46, fill: 7.5, cut: 15, rank: 9, clear: 5.6, free: 6, crown: .018, over: 1,
    bands: (W) => [b(W / 2, 'asphalt', { k: 1, y: -.2, f: .16, a: .1, tint: [1.35, 1.32, 1.25] }), b(1.1, 'gravel', { ...LOOSE, k: 3, y: -.26, f: .8, a: .5, tl: 1.5 })], verge: 1, ditch: [2.6, .7],
    lines: (h) => { const n = lanesOf(h * 2), a = h - 2.7 - n * 3.6, o = []; for (const s of [-1, 1]) { o.push([s * a, -.075, 0, 1], [s * (h - 2.7), .075, 0, 1]); for (let i = 1; i < n; i++) o.push([s * (a + i * 3.6), .065, 3, 12]); } return o; },
    ext: ['median', 'guard'], props: ['mast', 'gantry', 'reflector', 'sign'], bridge: ['girder', 'arch', 'mast'], speed: 27, lane: (W) => { const n = lanesOf(W); return Array.from({ length: n }, (_, i) => W / 2 - 2.7 - (i + .5) * 3.6); }, traffic: 1 },
  { id: 'road', name: 'Country road', blurb: 'Two lanes, gravel shoulders, drains, marker posts and a line of power poles.', w: 7.2, wr: [5, 11], grade: .09, R: 26, vs: 24, fill: 5, cut: 13, rank: 6.5, clear: 5, free: 2.4, crown: .022,
    bands: (W) => [b(W / 2, 'asphalt', { k: 1, y: -.08, f: .14, a: .14, tint: [1.45, 1.42, 1.32] }), b(1, 'gravel', { ...LOOSE, k: 3, y: -.13, f: .7, a: .55, tl: 1.5 })], verge: .7, ditch: [1.9, .55], lines: twoLane,
    ext: ['guardHigh'], props: ['reflector', 'pole', 'sign', 'weeds'], bridge: ['stone', 'girder', 'arch'], speed: 15, lane: (W) => [W / 4], traffic: 1 },
  { id: 'street', name: 'City street', blurb: 'Kerbs, paved sidewalks, street trees, lamps and zebra crossings at every corner.', w: 9, wr: [6, 16], grade: .1, R: 14, vs: 18, fill: 4.5, cut: 13, rank: 7, clear: 5, free: 2.2, crown: .018, kerb: .15,
    bands: (W) => [b(W / 2, 'asphalt', { k: 1, y: -.07, tint: [1.3, 1.27, 1.2] }), b(3, 'slabs', { k: 2, y0: .1, y: .13, tl: 1.5, f: .1, a: .05 })], verge: .8, walk: 3,
    lines: (h) => [[-.12, -.055, 0, 1], [.12, -.055, 0, 1], ...(h > 5.4 ? [[h - 2.3, .05, 0, 1], [-h + 2.3, .05, 0, 1]] : [])],
    ext: ['kerb', 'edge'], props: ['lamp', 'pitTree', 'bench', 'bin', 'hydrant'], bridge: ['stone', 'girder', 'arch'], speed: 11, lane: (W) => [Math.min(W / 4, 2.1)], traffic: 1 },
  { id: 'avenue', name: 'Boulevard', blurb: 'A wide street split by a planted strip, with trees down the middle and on both sides.', w: 19, wr: [14, 26], grade: .08, R: 26, vs: 22, fill: 4.5, cut: 13, rank: 7.5, clear: 5, free: 2.4, crown: .012, kerb: .15,
    bands: (W) => [b(1.9, 'turf', { ...LOOSE, k: 6, y: .1 }), b(W / 2 - 1.9, 'asphalt', { k: 1, y0: 0, y: -.09, tint: [1.3, 1.27, 1.2] }), b(3.6, 'hex', { k: 2, y0: .1, y: .13, tl: 1.7, f: .1, a: .05 })], verge: .8, walk: 3.6,
    lines: (h) => [2.2, -2.2].map((t) => [t, -.05, 0, 1]).concat([[(h + 1.9) / 2, .055, 3, 9], [-(h + 1.9) / 2, .055, 3, 9]]),
    ext: ['kerb', 'kerbIn', 'edge'], props: ['lamp', 'pitTree', 'medianTree', 'bench', 'bin'], bridge: ['stone', 'girder', 'arch'], speed: 13, lane: (W) => [1.9 + (W / 2 - 1.9) * .27, 1.9 + (W / 2 - 1.9) * .75], traffic: 1 },
  { id: 'brick', name: 'Brick road', blurb: 'Fired brick laid across the way, granite kerbs, herringbone footways and iron lamps.', w: 6.4, wr: [4, 11], grade: .1, R: 13, vs: 16, fill: 4, cut: 12, rank: 6, clear: 5, free: 2, crown: .03, kerb: .13,
    bands: (W) => [b(W / 2 - .42, 'brick', { k: 8, y: -.09, tl: 1.15, turn: true }), b(.42, 'cobble', { k: 8, y: -.1, tl: 1.1 }), b(1.9, 'herring', { k: 2, y0: .06, y: .09, tl: 1.3, f: .1, a: .05 })], verge: .8, walk: 1.9,
    ext: ['kerb', 'edge'], props: ['ironLamp', 'pitTree', 'bench', 'bollard'], bridge: ['stone', 'covered', 'arch'], speed: 8, lane: (W) => [W / 4], traffic: .6 },
  { id: 'cobble', name: 'Cobbled lane', blurb: 'Rounded setts with stone gutters between mossy dry stone walls.', w: 4.2, wr: [2.6, 8], grade: .14, R: 9, vs: 11, fill: 3.4, cut: 11, rank: 5, clear: 4.4, free: 1.8, crown: .035,
    bands: (W) => [b(W / 2 - .3, 'cobble', { k: 8, y: -.07, tl: 1.5 }), b(.34, 'flag', { k: 8, y: -.09, tl: 1.4, f: .35, a: .5, tint: [.85, .85, .85] })], verge: 1.3,
    ext: ['stoneWall'], props: ['ironLamp', 'weeds'], bridge: ['stone', 'garden'], speed: 5, lane: (W) => [W / 4], traffic: .25 },
  { id: 'concrete', name: 'Concrete road', blurb: 'Poured slabs with sealed joints, a rougher ride and a long life.', w: 7.4, wr: [5, 12], grade: .08, R: 30, vs: 26, fill: 5, cut: 13, rank: 6.4, clear: 5, free: 2.4, crown: .016,
    bands: (W) => [b(W / 2, 'slabroad', { k: 1, y: -.06, tl: W, f: .06, a: .05 }), b(.9, 'pea', { ...LOOSE, k: 3, y: -.12, f: .7, a: .5, tl: 1.7 })], verge: .7, ditch: [1.9, .5],
    lines: (h) => [[0, -.06, 3, 9], [h - .3, .06, 0, 1], [-h + .3, .06, 0, 1]], ext: ['guardHigh'], props: ['reflector', 'sign', 'weeds'], bridge: ['girder', 'arch'], speed: 15, lane: (W) => [W / 4], traffic: .8 },
  { id: 'gravel', name: 'Gravel road', blurb: 'Loose stone swept to the edges by wheels, packed smooth in the tracks.', w: 5.6, wr: [3.4, 9], grade: .12, R: 14, vs: 14, fill: 3.6, cut: 12, rank: 4, clear: 4.6, free: 2, crown: .03, soft: true,
    bands: (W) => [b(W / 2, 'pea', { ...LOOSE, k: 4, y: -.06, tl: 1.8, f: .5, a: .55 }), b(.5, 'gravel', { ...LOOSE, k: 3, y: -.1, tl: 1.3, f: .55, a: .7 })], rel: 'gravel', verge: .6, ditch: [1.6, .42], pack: ['dirt', .55],
    props: ['snowlessPost', 'weeds', 'stones'], bridge: ['log', 'covered', 'girder'], deck: 'timber', speed: 10, lane: () => [0], traffic: .35 },
  { id: 'dirt', name: 'Dirt road', blurb: 'Two wheel tracks worn to earth with grass still growing down the middle.', w: 3.4, wr: [2.4, 6], grade: .16, R: 9, vs: 9, fill: 3, cut: 11, rank: 3, clear: 4.4, free: 1.7, crown: 0, soft: true,
    bands: (W) => [b(W * .11, 'patchy', { ...LOOSE, k: 6, y: .05, f: .26, a: .5, biome: 1 }), b(W * .39, 'dirt', { ...LOOSE, k: 4, y: 0, tl: 2.2, f: .6, a: .9 })], rel: 'track', verge: 1,
    ext: ['railFence'], props: ['weeds', 'stones'], bridge: ['log', 'covered'], deck: 'timber', speed: 7, lane: () => [0], traffic: .25 },
  { id: 'mud', name: 'Mud road', blurb: 'Deep wet ruts that hold puddles. Slides and tyre ridges included.', w: 3.6, wr: [2.4, 6], grade: .15, R: 9, vs: 8, fill: 3, cut: 11, rank: 2.9, clear: 4.4, free: 1.6, crown: 0, soft: true,
    bands: (W) => [b(W / 2, 'mud', { ...LOOSE, k: 4, y: 0, tl: 1.7, f: .7, a: 1, tint: [2.3, 2.3, 2.2] })], rel: 'ruts', wet: .62, verge: 1, props: ['weeds', 'tussock'], bridge: ['log', 'covered'], deck: 'timber', speed: 5, lane: () => [0], traffic: .2 },
  { id: 'redearth', name: 'Red earth road', blurb: 'Graded outback clay with a raised lip each side and run-off drains.', w: 6.4, wr: [4, 10], grade: .1, R: 20, vs: 18, fill: 3.6, cut: 12, rank: 3.9, clear: 4.6, free: 2, crown: .026, soft: true,
    bands: (W) => [b(W / 2, 'redsoil', { ...LOOSE, k: 4, y: -.05, tl: 2.1, f: .5, a: .6, tint: [.82, 1, 1.15] }), b(.8, 'redsoil', { ...LOOSE, k: 3, y: .12, tl: 1.7, tint: [.8, .8, .85], f: .7, a: .8 })], rel: 'gravel', pack: ['desertpave', .5], verge: .8, ditch: [1.4, .3], props: ['snowlessPost', 'stones'], bridge: ['log', 'girder'], deck: 'timber', speed: 11, lane: () => [0], traffic: .35 },
  { id: 'sand', name: 'Sand track', blurb: 'Soft ruts through dunes, with slatted fences holding the sand back.', w: 3.8, wr: [2.4, 7], grade: .14, R: 10, vs: 9, fill: 3, cut: 10, rank: 2.8, clear: 4.4, free: 1.6, crown: 0, soft: true,
    bands: (W) => [b(W / 2, 'sand', { ...LOOSE, k: 4, y: 0, tl: 2.4, f: 1.3, a: 1.2 })], rel: 'track', verge: 1.4, ext: ['dune'], props: ['tussock'], bridge: ['log'], deck: 'deck', speed: 6, lane: () => [0], traffic: .2 },
  { id: 'snow', name: 'Snow road', blurb: 'Ploughed and packed, with banks thrown up both sides and tall marker poles.', w: 6.2, wr: [4, 10], grade: .1, R: 18, vs: 16, fill: 4, cut: 12, rank: 5.2, clear: 5, free: 2.2, crown: .012, soft: true,
    bands: (W) => [b(W / 2, 'snow', { ...LOOSE, k: 4, y: -.02, tl: 2.6, tint: [.86, .89, .93], f: .3, a: .4 }), b(.7, 'snow', { ...LOOSE, k: 3, y: .62, tl: 1.7, f: .2, a: .2 }), b(1.3, 'snow', { ...LOOSE, k: 3, y: 0, tl: 2.1, f: 1.1, a: .9 })], rel: 'snow', pack: ['asphalt', .42], verge: .5, props: ['snowPole'], bridge: ['girder', 'covered'], deck: 'snow', speed: 9, lane: (W) => [W / 4], traffic: .4 },
  { id: 'broken', name: 'Abandoned road', blurb: 'Cracked, sunken and coming apart, with weeds through every joint.', w: 6.4, wr: [4, 10], grade: .1, R: 20, vs: 18, fill: 4, cut: 12, rank: 4.4, clear: 5, free: 2, crown: .02, broken: 1,
    bands: (W) => [b(W / 2, 'asphalt', { k: 1, y: -.05, tint: [2, 1.95, 1.8], f: .7, a: 1.1 }), b(.7, 'dirt', { ...LOOSE, k: 3, y: -.08, tl: 2, f: .8, a: .9 })], rel: 'broken', verge: 1, lines: twoLane, ext: ['guardOld'], props: ['weeds', 'tussock', 'stones'], bridge: ['girder', 'stone'], speed: 6, lane: (W) => [W / 4], traffic: 0 },
  { id: 'logroad', name: 'Log road', blurb: 'Corduroy: split logs laid side by side over boggy ground.', w: 3.4, wr: [2.2, 6], grade: .12, R: 12, vs: 10, fill: 2.4, cut: 10, rank: 3.1, clear: 4.4, free: 1.2, crown: 0, soft: true,
    bands: (W) => [b(W / 2 + .1, 'mud', { ...LOOSE, k: 4, y: -.12, tl: 1.7, f: .8, a: 1, tint: [2.3, 2.3, 2.2] })], wet: .3, verge: .9, props: ['corduroy', 'tussock', 'weeds'], bridge: ['log'], deck: 'timber', speed: 5, lane: () => [0], traffic: .15 },
  { id: 'roman', name: 'Roman road', blurb: 'Great fitted slabs on a high crown, kerb stones, milestones and cypress trees.', w: 4.4, wr: [3, 8], grade: .11, R: 26, vs: 18, fill: 3.4, cut: 11, rank: 5.1, clear: 4.6, free: 2, crown: .07,
    bands: (W) => [b(W / 2, 'flag', { k: 8, y: -.2, tl: 2.7, tint: [.8, .82, .86], f: 0 }), b(1.2, 'pea', { ...LOOSE, k: 3, y0: -.12, y: -.24, tl: 1.7, f: .7, a: .7 })], verge: .6, ditch: [1.6, .45], ext: ['kerbStones'], props: ['milestone', 'cypress', 'weeds'], bridge: ['stone', 'aqueduct'], speed: 5, lane: () => [0], traffic: 0 },
  { id: 'race', name: 'Race track', blurb: 'Wide smooth tarmac, striped kerbs, gravel traps, armco and tyre walls.', w: 12, wr: [8, 18], grade: .07, R: 22, vs: 26, fill: 5, cut: 14, rank: 8, clear: 5, free: 2.6, crown: 0, over: 1,
    bands: (W) => [b(W / 2, 'asphalt', { k: 1, y: 0, tint: [.85, .85, .9] }), b(1.1, 'concrete', { k: 5, y0: 0, y: .05, tl: 2 }), b(4.2, 'pea', { ...LOOSE, k: 3, y0: -.03, y: -.05, tl: 1.6, f: .4, a: .5 })], verge: 1.2, lines: (h) => [[h - .22, .09, 0, 1], [-h + .22, .09, 0, 1]], ext: ['armco'], props: ['tyres', 'brakeBoard'], bridge: ['girder', 'arch'], speed: 34, lane: () => [2, -2], oneWay: true, traffic: .7 },
  { id: 'runway', name: 'Runway', blurb: 'Level and straight, with threshold bars, numbers of lights and a windsock.', w: 26, wr: [16, 40], grade: .02, R: 220, vs: 70, fill: 9, cut: 22, rank: 10, clear: 6, free: 3, crown: .008, over: 1,
    bands: (W) => [b(W / 2, 'asphalt', { k: 1, y: -.08, tint: [1.5, 1.5, 1.5], f: .1, a: .05 }), b(2.4, 'concrete', { k: 3, y: -.12, tl: 3, tint: [.6, .6, .6], f: .3, a: .25 })], verge: 4, runway: true, lines: (h) => [[0, .28, 14, 26], [h - .7, .3, 0, 1], [-h + .7, .3, 0, 1]], props: ['runwayLight', 'windsock'], bridge: ['girder'], speed: 40, lane: () => [0], oneWay: true, traffic: 0 },
];

const PATHS = [
  { id: 'sidewalk', name: 'Sidewalk', blurb: 'Concrete paving slabs with a neat edging strip.', w: 2, wr: [1.2, 5], grade: .12, R: 4, vs: 8, fill: 2.2, cut: 9, rank: 2.4, clear: 3, free: 1.3, bands: (W) => [b(W / 2, 'slabs', { k: 2, y: -.02, tl: 1.3 })], verge: .8, ext: ['edge'], props: ['bollardFew'], bridge: ['girder', 'garden'] },
  { id: 'bike', name: 'Bike path', blurb: 'Smooth coloured tarmac with a dashed centre line and low lights.', w: 3, wr: [2, 6], grade: .09, R: 9, vs: 14, fill: 2.6, cut: 10, rank: 2.6, clear: 3.2, free: 1.5, crown: .01, bands: (W) => [b(W / 2, 'asphalt', { k: 1, y: -.02, tint: [3.2, 1.05, .8], f: .08, a: .06 }), b(.35, 'pea', { ...LOOSE, k: 3, y: -.04, tl: 1.6, f: .45, a: .5 })], verge: .7, lines: (h) => [[0, .045, 1, 3], [h - .1, .035, 0, 1], [-h + .1, .035, 0, 1]], props: ['lowLight'], bridge: ['girder', 'mastFoot'] },
  { id: 'footpath', name: 'Gravel path', blurb: 'Raked pea gravel held in by timber edging.', w: 1.8, wr: [1, 4], grade: .14, R: 4, vs: 7, fill: 2, cut: 8, rank: 2.1, clear: 2.8, free: 1.2, crown: .02, bands: (W) => [b(W / 2, 'pea', { ...LOOSE, k: 4, y: -.02, tl: 1.5 })], verge: .7, ext: ['boardEdge'], props: ['benchFew'], bridge: ['garden', 'log'], deck: 'deck' },
  { id: 'trail', name: 'Dirt trail', blurb: 'Single track: bare earth, roots, stones and painted waymarks.', w: 1, wr: [.6, 2.4], grade: .34, R: 2.6, vs: 3.4, fill: 1.8, cut: 7, rank: 1.5, clear: 2.6, free: 1, soft: true, bands: (W) => [b(W / 2, 'dirt', { ...LOOSE, k: 4, y: -.03, tl: 1.8, f: .55, a: .75 })], rel: 'trail', verge: .5, props: ['roots', 'stones', 'waymark', 'weeds'], bridge: ['log', 'rope'], deck: 'deck' },
  { id: 'mudtrail', name: 'Mud trail', blurb: 'Boot-churned and wet, with logs dropped across the worst of it.', w: 1.2, wr: [.7, 2.6], grade: .28, R: 2.8, vs: 3.4, fill: 1.8, cut: 7, rank: 1.4, clear: 2.6, free: 1, soft: true, bands: (W) => [b(W / 2, 'mud', { ...LOOSE, k: 4, y: -.04, tl: 1.3, f: .6, a: .9, tint: [2.3, 2.3, 2.2] })], rel: 'boots', wet: .6, verge: .5, props: ['crossLogs', 'tussock', 'weeds'], bridge: ['log', 'rope'], deck: 'deck' },
  { id: 'sandpath', name: 'Sand path', blurb: 'Soft footprints between rope posts, straight through the dunes to the beach.', w: 1.7, wr: [1, 4], grade: .24, R: 3, vs: 4, fill: 1.8, cut: 7, rank: 1.6, clear: 2.6, free: 1, soft: true, bands: (W) => [b(W / 2, 'sand', { ...LOOSE, k: 4, y: -.03, tl: 1.9, f: .7, a: .8 })], rel: 'boots', verge: .7, ext: ['ropeFence'], props: ['tussock'], bridge: ['log'], deck: 'deck' },
  { id: 'forest', name: 'Forest path', blurb: 'A soft bed of needles and leaves winding between ferns.', w: 1.6, wr: [.8, 3.4], grade: .26, R: 3, vs: 4, fill: 1.8, cut: 7, rank: 1.7, clear: 2.6, free: 1, soft: true, bands: (W) => [b(W * .3, 'needles', { ...LOOSE, k: 4, y: -.03, tl: 1.1, f: .3, a: .5 }), b(W * .2, 'litter', { ...LOOSE, k: 4, y: 0, tl: 1.5, f: .9, a: 1 })], rel: 'trail', verge: .5, props: ['ferns', 'roots', 'waymark'], bridge: ['log', 'rope'], deck: 'deck' },
  { id: 'woodchip', name: 'Woodchip trail', blurb: 'Springy bark chippings edged with whole logs.', w: 1.8, wr: [1, 4], grade: .2, R: 3.4, vs: 5, fill: 1.8, cut: 7, rank: 1.8, clear: 2.6, free: 1, bands: (W) => [b(W / 2, 'mulch', { ...LOOSE, k: 4, y: -.02, tl: 1.2, f: .16, a: .3 })], verge: .6, ext: ['logEdge'], props: ['waymark', 'ferns'], bridge: ['log', 'garden'], deck: 'deck' },
  { id: 'boardwalk', name: 'Boardwalk', blurb: 'Planks on posts. Skips over marsh, dunes and shallow water without touching the ground.', w: 1.9, wr: [1, 5], grade: .14, R: 4, vs: 9, fill: 99, cut: 6, rank: 2.2, clear: 2.8, free: .55, raised: .42, stilts: true, bands: (W) => [b(W / 2, 'deck', { k: 9, y: 0, tl: 1.05, turn: true })], verge: 0, ext: ['deckEdge', 'handrail'], props: ['stilt'], bridge: [] },
  { id: 'stepping', name: 'Stepping stones', blurb: 'Flat stones set a stride apart, through grass or across a shallow stream.', w: .9, wr: [.6, 1.8], grade: .3, R: 2.6, vs: 3.6, fill: 99, cut: 6, rank: 1.2, clear: 2.6, free: .16, stilts: 'stones', bands: (W) => [], verge: .3, props: ['steppers'], bridge: [] },
  { id: 'flagpath', name: 'Flagstone path', blurb: 'Irregular slabs with grass in the joints and flowers along the edge.', w: 1.7, wr: [1, 4], grade: .16, R: 3.4, vs: 6, fill: 2, cut: 8, rank: 2.05, clear: 2.8, free: 1.1, bands: (W) => [b(W / 2, 'flag', { k: 8, y: -.01, tl: 1.7, f: .18, a: .3 })], verge: .6, props: ['flowers', 'lowLantern'], bridge: ['garden', 'stone'] },
  { id: 'brickwalk', name: 'Brick walk', blurb: 'Herringbone brick with an upright border course.', w: 1.8, wr: [1, 4], grade: .13, R: 3.6, vs: 7, fill: 2, cut: 8, rank: 2.3, clear: 2.8, free: 1.2, bands: (W) => [b(W / 2 - .22, 'herring', { k: 8, y: 0, tl: 1.2 }), b(.24, 'brick', { k: 8, y: 0, tl: .9, f: .05, a: .1 })], verge: .7, ext: ['hedge'], props: ['lowLantern', 'benchFew'], bridge: ['garden', 'stone'] },
  { id: 'steps', name: 'Stone steps', blurb: 'Climbs straight up a hillside. Lays steps on the steep parts and landings between.', w: 1.9, wr: [1.1, 5], grade: .72, R: 3, vs: 3, fill: 2, cut: 6, rank: 1.9, clear: 2.8, free: 1.1, stairs: true, bands: (W) => [b(W / 2, 'flag', { k: 8, y: 0, tl: 1.7, tint: [.95, .95, .95], f: .12, a: .2 })], verge: .5, ext: ['chain'], props: ['weeds', 'stones'], bridge: ['garden', 'log'] },
  { id: 'mountain', name: 'Mountain path', blurb: 'A narrow ledge of broken rock, cairns to follow and stones along the drop.', w: 1.2, wr: [.7, 2.6], grade: .36, R: 2.6, vs: 3.4, fill: 1.6, cut: 7, rank: 1.55, clear: 2.6, free: 1, soft: true, bands: (W) => [b(W / 2, 'gravel', { ...LOOSE, k: 4, y: -.03, tl: 1.5, tint: [1.05, 1, .92], f: .5, a: .8 })], rel: 'trail', verge: .3, props: ['edgeRocks', 'cairn', 'stones'], bridge: ['rope', 'log'], deck: 'deck' },
  { id: 'garden', name: 'Garden walk', blurb: 'Pale gravel between clipped hedges, with lanterns to light the way.', w: 2.4, wr: [1.4, 6], grade: .1, R: 4, vs: 9, fill: 2, cut: 8, rank: 2.25, clear: 2.8, free: 1.2, crown: .015, bands: (W) => [b(W / 2, 'pea', { ...LOOSE, k: 4, y: -.02, tl: 1.4, tint: [1.25, 1.22, 1.15] }), b(.2, 'brick', { k: 8, y: .03, tl: .9 })], verge: .9, ext: ['hedge'], props: ['lowLantern', 'benchFew', 'flowers'], bridge: ['garden', 'stone'] },
];

const RAILS = [
  { id: 'rail', name: 'Railway', blurb: 'One track on timber sleepers and stone ballast, with signals and level crossings.', w: 3.6, wr: [3.4, 3.8], grade: .026, R: 70, vs: 50, fill: 6.5, cut: 13, rank: 5.6, clear: 6.2, free: 3.2, rail: { tracks: [0], gauge: .7175, sleeper: 'wood', every: .62 },
    bands: (W) => [b(1.45, 'ballast', { ...LOOSE, k: 7, y0: -.27, y: -.29, tl: 1.25, tint: [.72, .82, .9] }), b(W / 2 - .45, 'ballast', { ...LOOSE, k: 7, y: -.78, tl: 1.25, tint: [.68, .78, .86], f: .45, a: .6 })], verge: .7, ditch: [1.6, .4], drop: -.78, props: ['signal', 'telegraph', 'weeds'], bridge: ['trestle', 'iron', 'viaduct'], speed: 14 },
  { id: 'mainline', name: 'Electric main line', blurb: 'Two tracks on concrete sleepers under overhead wires.', w: 8, wr: [7.6, 9], grade: .022, R: 95, vs: 60, fill: 7, cut: 14, rank: 5.8, clear: 6.6, free: 4, over: .5, rail: { tracks: [-2.1, 2.1], gauge: .7175, sleeper: 'concrete', every: .62 },
    bands: (W) => [b(3.5, 'ballast', { ...LOOSE, k: 7, y0: -.27, y: -.29, tl: 1.25, tint: [.78, .92, 1.02] }), b(W / 2 - 2.7, 'ballast', { ...LOOSE, k: 7, y: -.82, tl: 1.25, tint: [.74, .88, .98], f: .45, a: .6 })], verge: .8, ditch: [1.7, .45], drop: -.82, ext: ['wireFence'], props: ['catenary', 'signal'], bridge: ['viaduct', 'iron', 'girder'], speed: 26 },
  { id: 'highspeed', name: 'High-speed line', blurb: 'Track fixed to a concrete slab, glass sound walls, and no level crossings at all.', w: 9, wr: [8.6, 10], grade: .03, R: 150, vs: 80, fill: 7, cut: 14, rank: 8.5, clear: 7, free: 5, over: 1, rail: { tracks: [-2.3, 2.3], gauge: .7175, sleeper: 'slab', every: .65 },
    bands: (W) => [b(3.9, 'concrete', { k: 2, y0: -.3, y: -.32, tl: 3, tint: [.85, .87, .9] }), b(W / 2 - 3.9 + .5, 'gravel', { ...LOOSE, k: 7, y0: -.42, y: -.46, tl: 1.4, f: .4, a: .5 })], verge: .8, ditch: [1.6, .45], drop: -.46, ext: ['soundWall'], props: ['catenary'], bridge: ['girder', 'viaduct'], speed: 46 },
  { id: 'tram', name: 'Tramway', blurb: 'Grooved rails sunk in a lawn between low kerbs, with poles and wires.', w: 6.4, wr: [6.2, 7.4], grade: .07, R: 22, vs: 20, fill: 4, cut: 12, rank: 5.4, clear: 5.2, free: 2.2, rail: { tracks: [-1.55, 1.55], gauge: .7175, sleeper: 'none', every: 1, flush: true }, kerb: .1,
    bands: (W) => [b(W / 2, 'turf', { ...LOOSE, k: 6, y: -.04 }), b(.9, 'basket', { k: 2, y0: .06, y: .06, tl: 1.2, f: .1, a: .1 })], verge: .7, walk: .9, ext: ['kerb', 'edge'], props: ['tramPole'], bridge: ['stone', 'girder'], speed: 9 },
  { id: 'narrow', name: 'Narrow gauge', blurb: 'A light mine or garden line that turns tight and clings to the hills.', w: 2.2, wr: [2, 2.8], grade: .05, R: 20, vs: 16, fill: 3.5, cut: 9, rank: 3.6, clear: 4, free: 2, rail: { tracks: [0], gauge: .38, sleeper: 'rough', every: .55 }, soft: true,
    bands: (W) => [b(.8, 'gravel', { ...LOOSE, k: 7, y0: -.13, y: -.15, tl: 1.2, tint: [.95, .82, .7] }), b(W / 2 - .3, 'dirt', { ...LOOSE, k: 7, y: -.4, tl: 1.9, f: .5, a: .7 })], verge: .5, drop: -.4, props: ['weeds', 'stones', 'mineLamp'], bridge: ['trestle', 'iron'], speed: 7 },
  { id: 'metro', name: 'Elevated metro', blurb: 'Two tracks on a riveted steel deck above the streets, with stations in the air.', w: 8.4, wr: [8.2, 9.4], grade: .05, R: 55, vs: 40, fill: 999, cut: 14, rank: 0, clear: 2, free: 7, raised: 6.8, elevated: true, bands: () => [], verge: 0, ext: ['steelDeck'], props: ['metroPier'], bridge: [], speed: 17, rail: { tracks: [-2, 2], gauge: .7175, sleeper: 'wood', every: .7 } },
  { id: 'cog', name: 'Cog railway', blurb: 'A toothed rail between the running rails pulls little red cars straight up a mountain.', w: 3.2, wr: [3, 3.6], grade: .24, R: 34, vs: 16, fill: 4, cut: 17, rank: 5, clear: 4.6, free: 2.2, rail: { tracks: [0], gauge: .7175, sleeper: 'wood', every: .7, rack: true },
    bands: (W) => [b(1.35, 'gravel', { ...LOOSE, k: 7, y0: -.27, y: -.29, tl: 1.2 }), b(W / 2 - .5, 'gravel', { ...LOOSE, k: 7, y: -.6, tl: 1.2, f: .45, a: .6 })], verge: .5, drop: -.6, props: ['signal', 'stones', 'weeds'], bridge: ['viaduct', 'trestle'], speed: 6 },
  { id: 'oldrail', name: 'Abandoned railway', blurb: 'Rusted rails, missing sleepers and weeds in the ballast. Nothing has run here for years.', w: 3.6, wr: [3.4, 3.8], grade: .03, R: 60, vs: 34, fill: 5.5, cut: 12, rank: 3.5, clear: 5, free: 2.6, dead: true, soft: true, rail: { tracks: [0], gauge: .7175, sleeper: 'wood', every: .66 },
    bands: (W) => [b(1.45, 'ballast', { ...LOOSE, k: 7, y0: -.23, y: -.26, tl: 1.25, tint: [.62, .62, .55], f: .6, a: 1 }), b(W / 2 - .45, 'dirt', { ...LOOSE, k: 7, y: -.7, tl: 1.9, f: .7, a: 1 })], verge: .7, drop: -.7, props: ['trackWeeds', 'weeds', 'tussock', 'stones'], bridge: ['trestle', 'iron'], speed: 3 },
  { id: 'monorail', name: 'Monorail', blurb: 'A concrete beam carried on columns. The ground below is hardly touched.', w: 1, wr: [.9, 1.3], grade: .06, R: 40, vs: 44, fill: 999, cut: 14, rank: 0, clear: 2, free: 7, raised: 6.6, elevated: true, bands: () => [], verge: 0, ext: ['beam'], props: ['pylon'], bridge: [], speed: 22, rail: { mono: true, tracks: [0] } },
];

const AREAS = [
  { id: 'parking', name: 'Parking lot', blurb: 'Draw a loop. It levels the ground, paints as many bays as fit, then adds islands, lamps and cars.', area: true, m: 'asphalt', tl: 2.5, k: 1, tint: [1.15, 1.15, 1.15], rank: 3.5, kerb: .14, bays: 'white', props: ['lotLamp', 'cars'], verge: 1.6 },
  { id: 'gravellot', name: 'Gravel lot', blurb: 'Draw a loop. A rolled stone yard with log rails and a few parked cars.', area: true, m: 'pea', tl: 1.8, k: 4, world: true, tint: [1, 1, 1], rank: 3.3, soft: true, bays: 'none', edge: 'log', props: ['cars'], verge: 1.4 },
  { id: 'greenlot', name: 'Grass parking', blurb: 'Draw a loop. Concrete lattice with grass growing through, bays marked in brick.', area: true, m: 'grasspave', tl: .9, k: 8, tint: [1, 1, 1], rank: 3.4, kerb: .1, bays: 'brick', props: ['cars'], verge: 1.4 },
  { id: 'square', name: 'Town square', blurb: 'Draw a loop. Fan-laid setts with a fountain, benches, planters and lamps.', area: true, m: 'fan', tl: 2.1, k: 8, tint: [1.1, 1.08, 1.04], rank: 3.6, kerb: .1, bays: 'none', props: ['square'], verge: 1.4 },
];

export const GROUPS = [['road', 'Roads', ROADS], ['path', 'Paths', PATHS], ['rail', 'Rails', RAILS], ['area', 'Lots', AREAS]];
export const TYPES = GROUPS.flatMap(([g, , l]) => l.map((t) => ({ crown: 0, vs: 10, verge: .6, ext: [], props: [], bridge: ['girder'], free: 1.5, speed: 1.6, lane: () => [0], ...t, group: g })));
export const TYPE = Object.fromEntries(TYPES.map((t) => [t.id, t]));

/** The cross-section of a type at a given width: bands with their offsets, and where each zone ends. */
export function section(T, W) {
  if (T.area) return { bands: [], hc: 0, edge: 0, wF: T.verge, deck: 0 };
  const out = []; let t = 0, y = 0, hc = W / 2;
  for (const q of T.bands(W)) { const y0 = q.y0 != null ? q.y0 : y; out.push({ ...q, t0: t, t1: t + q.w, y0, y1: q.y, m: L[q.m], name: q.m }); t += q.w; y = q.y; }
  if (!out.length) t = W / 2;
  const edge = t, dw = T.ditch ? T.ditch[0] : 0, wF = edge + T.verge + dw, walk = T.walk || 0;
  return { bands: out, hc, edge, wF, end: y, deck: T.rail ? Math.max(...T.rail.tracks.map(Math.abs)) + 1.9 : walk ? hc + walk : hc + (T.group === 'road' && !T.deck ? .25 : 0), walk };
}
/** Height of the section at offset t, without ripples. Used for the ground, the mesh and things standing on it. */
export function secY(T, S, t) {
  const a = Math.abs(t); for (const q of S.bands) if (a <= q.t1) { const k = (a - q.t0) / (q.t1 - q.t0); return q.y0 + (q.y1 - q.y0) * (T.crown && q.k === 1 ? k * k * .5 + k * .5 : k); }
  const e = a - S.edge; if (e <= T.verge) return S.end - .03 * e; if (T.ditch) { const [w, d] = T.ditch, k = Math.min(1, (e - T.verge) / (w * .72)); return S.end - .03 * T.verge - d * (k * k * (3 - 2 * k)); } return S.end - .03 * T.verge;
}
/** Small-scale shape of loose surfaces: ruts, ridges, footprints. s along, t across. */
export function relief(kind, s, t, W, N2) {
  const h = W / 2, a = Math.abs(t), n = N2;
  switch (kind) {
    case 'ruts': { const g = Math.min(.82, h * .5), d = Math.abs(a - g), w = .3, f = Math.max(0, 1 - a / (h + .3)); return (-.2 * Math.exp(-(d * d) / (w * w * .5)) + .075 * Math.exp(-((d - .36) ** 2) / .018)) * (.7 + .5 * n(s * .11, 3)) * Math.min(1, f * 4) + .035 * n(s * 1.1, t * 1.7) * Math.min(1, f * 3) - .03; }
    case 'track': { const g = Math.min(.8, h * .52), d = a - g; return -.085 * Math.exp(-(d * d) / .09) * (.75 + .4 * n(s * .13, 1)) + .022 * n(s * .8, t * 1.4); }
    case 'gravel': { const g = Math.min(.85, h * .4), d = Math.min(Math.abs(a - g), Math.abs(a - g - (h > 2.6 ? 1.5 : 0))); return -.03 * Math.exp(-(d * d) / .16) + .05 * Math.exp(-((a - h + .15) ** 2) / .05) * (.6 + .6 * n(s * .3, 8)) + .012 * n(s * .9, t * 1.2); }
    case 'snow': { const g = Math.min(.8, h * .3), d = Math.min(Math.abs(a - h * .5 - g), Math.abs(a - h * .5 + g)); return (a < h ? -.045 * Math.exp(-(d * d) / .05) : 0) + (a > h ? .22 * n(s * .22, t > 0 ? 5 : 9) * Math.max(0, 1 - Math.abs(a - h - .75) / 1.1) : 0) + .01 * n(s, t); }
    case 'broken': return .05 * n(s * .14, t * .3) - .045 * Math.max(0, n(s * .35 + 4, t * .6)) - .1 * Math.max(0, n(s * .21, t * .32 + 7) - .52) + .02 * n(s * .6, t * .9 + 3);
    case 'trail': { const f = Math.max(0, 1 - (a / (h + .1)) ** 2); return (-.05 + .035 * n(s * .7, t * 1.3) + .02 * n(s * 1.9, t * 3)) * f; }
    case 'boots': { const f = Math.max(0, 1 - (a / (h + .1)) ** 2); return (-.05 + .05 * n(s * 1.25, t * 1.6) + .03 * n(s * 2.6, t * 3.1)) * f; }
  }
  return 0;
}
