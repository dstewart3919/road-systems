# Road Systems

An interactive 3D road and railway builder. Pick a type, drag it across hilly ground, and the land levels itself underneath. It runs in the browser, needs WebGL 2, and has no build step.

Open `index.html` through any web server, or serve the folder with GitHub Pages.

## What is in it

- **46 kinds of route:** highways, streets, brick, cobble, gravel, dirt and mud, sand paths, trails, sidewalks, boardwalks, steps, parking lots, squares, railways, tram, metro, cog railway, monorail and more. Each has its own sides: kerbs, ditches, fences, lamps, walls or planting.
- **Terrain:** a height map that cuts, fills and smooths itself for each route, with tunnels and bridges where needed. You can also raise, dig, flatten and smooth it by hand.
- **Crossings:** routes join, cross on the level, or go over and under each other.
- **Railways:** switches, stations, buffer stops, level crossing gates, signals, track that leans into bends, and trains that slow for curves and stop at platforms.
- **Tools:** draw, edit points, swap type, change width, slope and age, undo and redo, and ride along any route or in the cab of a train.
- **Six landscapes**, day and night.

## Files

| File | What it does |
| --- | --- |
| `js/types.js` | Every kind of route, as data |
| `js/route.js` | Route shape, height profile, joins and crossings |
| `js/land.js` | Height map terrain |
| `js/build.js`, `js/props.js` | Route meshes and roadside objects |
| `js/bridge.js` | Fits Building Generator bridges to a route |
| `js/trains.js`, `js/stock.js` | Train movement, signals and rolling stock |
| `js/world.js`, `js/mats.js` | Scene, traffic, shaders and shadows |
| `js/scenes.js` | Sample networks for the six landscapes |
| `js/main.js` | Controls, saving and frame loop |
| `js/flora.js`, `js/geo.js`, `js/layers.js`, `js/util.js` | Plants, mesh helpers, texture list, maths |

## Credits

- Surfaces in `tex/` were baked from [Material Manager](https://github.com/dstewart3919/material-manager); turf, rock and red rock come from Terrain Destruction.
- Bridges use code from [Building Generator](https://github.com/dstewart3919/building-generator), copied into `vendor/`.
- [three.js](https://threejs.org) r170 (MIT), loaded from jsDelivr.
