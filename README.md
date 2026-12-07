<div align="center">

<a href="https://deep-sky-omega.vercel.app"><img src=".github/assets/hero.webp" alt="Deep Sky behind a landing page: violet nebula, green aurora and glowing stars" width="100%" /></a>

# ✦ deep-sky

**Put the universe behind your UI.**

A living, GPU-rendered background for the web: a nebula, northern lights, light beams, stars that react to your cursor,<br />
and 3D models lit by that sky. It renders in a Web Worker, so your app never drops a frame.

**[Live demo & playground](https://deep-sky-omega.vercel.app)** · [Install](#install) · [3D models](#3d-models) · [Frameworks](#frameworks) · [Options](#options) · [How it works](#how-it-works)

[![npm](https://img.shields.io/npm/v/deep-sky-background?color=8ab4ff&label=npm)](https://www.npmjs.com/package/deep-sky-background)
[![gzip](https://img.shields.io/badge/gzip-29%20kB-8ab4ff)](#performance)
[![dependencies](https://img.shields.io/badge/dependencies-0-8ab4ff)](package.json)
[![types](https://img.shields.io/badge/types-TypeScript-c9a7ff)](src/types.ts)
[![license](https://img.shields.io/badge/license-MIT-c9a7ff)](LICENSE)

</div>

---

## Highlights

- **Off the main thread.** The shader and the particles run in a Web Worker on an OffscreenCanvas. Your clicks, requests and renders stay instant.
- **Adapts to the device.** It measures its own frame time, lowers its resolution and then its frame rate on slower GPUs, backs off while your page runs long tasks, and pauses when off-screen.
- **3D models, lit by the sky.** Drop in a glTF file or a built-in shape: the cursor light, the aurora and the nebula light it, shockwaves bend it. Chrome, glass, hologram, neon wire and more, with bloom and light shafts.
- **Feels alive.** A light follows the cursor, stars swirl around it and link into constellations, clicks send shockwaves through the nebula, shooting stars cross the sky.
- **Fully themeable.** Ten presets, five for dark pages and five for light ones, each with a sunset, every color and every layer configurable live, with a smooth crossfade between dark and light themes.
- **Works everywhere.** Vanilla JS, React, Vue, Svelte, Angular, a `<deep-sky>` tag or a `<script>` from a CDN. TypeScript types included.
- **Polite by default.** Respects `prefers-reduced-motion`, is hidden from assistive tech, never blocks clicks, and falls back gracefully when WebGL or workers are missing.
- **Small.** 29 kB gzipped, zero dependencies. The 3D layer (15 kB) is only downloaded by pages that use it.

## Presets

Five dark first:

| ![Cosmos](.github/assets/cosmos.webp) | ![Synthwave](.github/assets/synthwave.webp) | ![Ember](.github/assets/ember.webp) | ![Abyss](.github/assets/abyss.webp) | ![Afterglow](.github/assets/afterglow.webp) |
| :--: | :--: | :--: | :--: | :--: |
| `cosmos` (default) | `synthwave` | `ember` | `abyss` | `afterglow` (a sunset) |

Five light first:

| ![Sunset](.github/assets/sunset.webp) | ![Mango](.github/assets/mango.webp) | ![Lagoon](.github/assets/lagoon.webp) | ![Iris](.github/assets/iris.webp) | ![Polar](.github/assets/polar.webp) |
| :--: | :--: | :--: | :--: | :--: |
| `sunset` | `mango` (a sunset) | `lagoon` | `iris` | `polar` |

`afterglow` and `mango` are sunsets on a warm coast, with a sun, clouds it lights and a sea that mirrors them. They are pictures to look at and ignore the pointer (`cursor: true`, `glow: true` and `click: 'shockwave'` bring it back). `sunset`, `iris` and `polar` are painted by a gradient mesh. Every preset has a dark and a light palette, and `theme` picks one. The presets removed in 0.4.0 still work and give the closest one (`graphite` → `cosmos`, `daybreak` → `sunset`, `horizon` and `flamingo` → `mango`, `mirage` → `lagoon`, `blossom` → `iris`, `porcelain` → `polar`). Build your own in the [playground](https://deep-sky-omega.vercel.app) and copy the generated code.

## 3D models

| ![Chrome](.github/assets/3d-chrome.webp) | ![Glass](.github/assets/3d-glass.webp) | ![Hologram](.github/assets/3d-hologram.webp) |
| :--: | :--: | :--: |
| `chrome` (liquid with `morph`) | `glass` | `hologram` |
| ![Iridescent](.github/assets/3d-iridescent.webp) | ![Neon wire](.github/assets/3d-wire.webp) | ![Nebula](.github/assets/3d-nebula.webp) |
| `iridescent` | `wire` | `nebula` |

Hang a model in the sky, and the sky lights it. **Try yours in the [playground](https://deep-sky-omega.vercel.app/#models)**: drop a `.glb` anywhere on the page, or paste its URL.


- **The roaming light is a real light.** It follows the cursor (or wanders), and its highlights slide across the surface.
- **The aurora colors are rim lights**, and the nebula frame is what metals reflect and glass refracts, split into colors at the edges.
- **Clicks hit it.** Each shockwave bulges the mesh as the ring passes through, flashes across it and sets it spinning.
- **It feels physical.** It leans towards the cursor, bobs, and materializes through a burning noise front when it loads.
- **HDR, 4× MSAA, bloom** and light shafts streaming from the cursor light past the model.

```js
createDeepSky(document.body, {
  preset: 'synthwave',
  models: { src: '/models/ship.glb', x: 0.72, size: 0.5 }, // or 'knot', or a list
});
```

`src` is a built-in shape (`'orb'`, `'knot'`, `'torus'`, `'crystal'`, `'gem'`, `'planet'`, `'cube'`), the URL of a `.glb` / `.gltf` file (relative to the page) or its bytes as an `ArrayBuffer` (a file the user picked, for instance). Files keep their materials (base color, metal and roughness, normal, emissive and occlusion maps) unless you choose a surface. Models are centered and scaled to fit, so any export works as is.

| Setting | Default | |
| --- | --- | --- |
| `material` | `'auto'` | `'auto'` (the file's materials, chrome for shapes), `'chrome'`, `'glass'`, `'hologram'`, `'iridescent'`, `'wire'`, `'nebula'` |
| `color` | palette | Tint; the light color of `hologram` and `wire` |
| `anchor` | none | An element (or a CSS selector) the model is attached to: it moves with it, and `x`, `y`, `size` become relative to its box |
| `x`, `y` | `0.5` | Center, as a fraction of the container or anchor (from the left, from the top) |
| `size` | `0.5` | Largest side, as a fraction of the container or anchor height |
| `rotation` | `[0, 0, 0]` | Starting orientation, in degrees |
| `spin` | `18` | Degrees per second around the vertical axis |
| `float` | `1` | Slow bobbing |
| `follow` | `0.35` | Leans towards the cursor |
| `react` | `1` | Strength of the shockwaves on it (`0` ignores them) |
| `morph` | `0` | Liquid surface, `0` to `2` |
| `glow` | `1` | Bloom |
| `rays` | `0.6` | Light shafts |
| `opacity` | `1` | |
| `reveal` | `1` | How much of it has materialized, `0` to `1`. Changes animate (it dissolves the way it appears); `0` keeps it hidden but ready |

A model that is removed dissolves away, and replacing one cross-fades between them.

**Attach it to your page.** The sky stays behind the viewport, so a model stays put while the page scrolls. Give it an `anchor` and it travels with that element instead: it scrolls in with its section, sticks with a sticky one, follows CSS animations. Lay out an empty box where the model should hang, and let CSS place it:

```html
<section class="feature">
  <div class="copy">…</div>
  <div id="stage" style="height: 70vh"></div>
</section>
```

```js
createDeepSky(document.body, { models: { src: 'knot', anchor: '#stage', size: 0.8 } });
```

The anchor is measured on every frame, and the worker only hears about it when it moved. Hide the anchor (`display: none`) to hide the model.

**Reveal it with the scroll.** Pass the model from the start with `reveal: 0`: its file is downloaded and its shaders compiled in the background while it stays invisible, so it appears without a hitch. Then drive `reveal` from the scroll:

```js
const model = { src: '/models/ship.glb', x: 0.7 };
const sky = createDeepSky(document.body, { models: { ...model, reveal: 0 } });

addEventListener('scroll', () => {
  const box = section.getBoundingClientRect();
  const seen = Math.min(innerHeight, box.bottom) - Math.max(0, box.top);
  const reveal = Math.round(Math.min(1, Math.max(0, seen / innerHeight)) * 20) / 20;
  sky.set({ models: { ...model, reveal } }); // steps of 5%: the sky eases between them
}, { passive: true });
```

The 3D layer needs WebGL 2. It renders in the worker with the rest, and the adaptive quality lowers its resolution first when frames get slow. Draco or meshopt compressed files aren't supported (`onModelError` tells you); animations and skins show their rest pose.

## Install

```bash
npm install deep-sky-background
```

Or without a build step:

```html
<script src="https://unpkg.com/deep-sky-background"></script>
<deep-sky fixed preset="ember"></deep-sky>
```

## Quick start

```js
import { createDeepSky } from 'deep-sky-background';

// the whole page
const sky = createDeepSky(document.body);

// or a single section, with options
createDeepSky(document.querySelector('.hero'), {
  preset: 'ember',
  meteors: { frequency: 2 },
  palette: { dark: { glow: '#7cf3e2' } },
});
```

The background is inserted as the first child of the container, behind its content (`z-index: -1`). When needed, the container gets `position: relative` and `isolation: isolate` so the layer stays above its own background. Content with a transparent background shows the sky; glassy surfaces (`backdrop-filter`) look especially good on top of it.

## Frameworks

<details open>
<summary><b>React</b></summary>

```tsx
import { DeepSky } from 'deep-sky-background/react';

export function Hero() {
  return (
    <DeepSky preset="ember" className="hero" onReady={(sky) => sky.pulse()}>
      <h1>Hello, universe</h1>
    </DeepSky>
  );
}
```

Every option is a prop. Props are compared by value, so inline objects don't restart anything.

</details>

<details>
<summary><b>Vue</b></summary>

```vue
<script setup>
import { DeepSky } from 'deep-sky-background/vue';

const options = { preset: 'ember' };
</script>

<template>
  <DeepSky :options="options" class="hero" @ready="(sky) => sky.pulse()">
    <h1>Hello, universe</h1>
  </DeepSky>
</template>
```

</details>

<details>
<summary><b>Svelte</b></summary>

```svelte
<script>
  import { deepSky } from 'deep-sky-background/svelte';
</script>

<section class="hero" use:deepSky={{ preset: 'ember' }}>
  <h1>Hello, universe</h1>
</section>
```

An action, so it works with Svelte 3, 4 and 5.

</details>

<details>
<summary><b>Angular</b></summary>

A ten-line directive is all it takes:

```ts
import { DestroyRef, Directive, ElementRef, afterNextRender, effect, inject, input } from '@angular/core';
import { createDeepSky, type DeepSkyInstance, type DeepSkyOptions } from 'deep-sky-background';

@Directive({ selector: '[deepSky]' })
export class DeepSkyDirective {
  readonly options = input<DeepSkyOptions>({}, { alias: 'deepSky' });
  private sky?: DeepSkyInstance;

  constructor() {
    const el: HTMLElement = inject(ElementRef).nativeElement;
    afterNextRender(() => (this.sky = createDeepSky(el, this.options())));
    effect(() => this.sky?.set(this.options(), true));
    inject(DestroyRef).onDestroy(() => this.sky?.destroy());
  }
}
```

```html
<section class="hero" [deepSky]="{ preset: 'ember' }">…</section>
```

</details>

<details>
<summary><b>Web Component</b></summary>

```html
<script type="module">
  import 'deep-sky-background/element';
</script>

<section class="hero">
  <deep-sky preset="blossom"></deep-sky>
  <h1>Hello, universe</h1>
</section>
```

`<deep-sky>` fills its parent (or the viewport with the `fixed` attribute). Attributes: `preset`, `theme`, `speed`, `animate`, `click`, `quality`, `intro`, `worker`, `model`, `model-material` and `model-anchor` (one 3D model), and one per layer (`nebula="1.5"` sets the intensity, `grid="false"` hides it). Every option is available through the `options` property:

```js
document.querySelector('deep-sky').options = { stars: { density: 2 } };
```

</details>

## Options

Everything is optional. Layers accept `false` (hidden), `true` (shown with the preset's values) or an object (shown, tweaked).

| Option | Type | Default | |
| --- | --- | --- | --- |
| `preset` | `'cosmos'` \| `'synthwave'` \| `'ember'` \| `'abyss'` \| `'afterglow'` \| `'sunset'` \| `'mango'` \| `'lagoon'` \| `'iris'` \| `'polar'` or a preset object | `'cosmos'` | Starting point for everything else |
| `theme` | `'dark' \| 'light' \| 'auto'` | preset's, else `'dark'` | `auto` follows `prefers-color-scheme`; changes crossfade |
| `palette` | `{ dark?: Partial<Palette>, light?: Partial<Palette> }` | preset's | See [palette](#palette) |
| `speed` | `number` | `1` | Time multiplier, `0` freezes the motion |
| `animate` | `boolean \| 'auto'` | `'auto'` | `false` renders one still frame; `auto` respects reduced motion |
| `intro` | `boolean` | `true` | Fade-in and rising ring of light on start |
| `click` | `'shockwave' \| 'ring' \| 'none'` | `'shockwave'` | What a click on the background does |
| `clickIgnore` | CSS selector | links, buttons, inputs… | Clicks on these never trigger the effect (also: `data-deep-sky-ignore`) |
| `grain` | `number` | `0.02` | Film grain, 0 to 0.3 |
| `vignette` | `number` | `0.6` | Darkened corners (dark theme) |
| `models` | shape name, model, or a list | none | See [3D models](#3d-models) |
| `quality` | `'low' \| 'medium' \| 'high' \| 'ultra'` or object | `'medium'` | See [performance](#performance) |
| `worker` | `boolean \| string \| URL` | `true` | `false` renders on the main thread; a URL loads the worker script from there |
| `fixed` | `boolean` | `true` on `<body>` | Cover the viewport instead of the container |
| `zIndex` | `number` | `-1` | z-index of the layer inside the container |
| `pauseWhenHidden` | `boolean` | `true` | Stop rendering off-screen and in background tabs |
| `yieldToPage` | `boolean` | `true` | Slow down while the page runs long tasks |
| `snapshot` | `boolean` | `false` | Keep a small copy of the sky (640 px on its long side, up to 30 times a second) in a hidden `canvas[data-deep-sky-snapshot]` the page can read. Safari won't let a page read the sky's own canvases, so glass that redraws the sky to bend it (such as [deep-glass](https://github.com/RaphaelPelerin/deep-glass) mirrors) reads this one |
| `onStats` | `(stats) => void` | | Every second: `fps`, `shaderFps`, `scale`, `particles`, `mode` |
| `onFallback` | `(mode, reason) => void` | | Called when it falls back to the main thread or to CSS |
| `onModelError` | `(src, error) => void` | | A model could not be shown (network, format, no WebGL 2) |

### Layers

| Layer | Settings (defaults) |
| --- | --- |
| `nebula` | `intensity` (1), `scale` (1, higher = smaller clouds), `shimmer` (0.22, slow drift towards warm tones) |
| `mesh` | A gradient mesh: large, vivid fields of color that melt into each other and drift, in both themes. Off unless the preset has one, `mesh: true` turns it on. `layout` (`'diagonal'`, `'horizon'`, `'coast'`, `'bloom'`, `'corners'`, or your own points: `[{ x, y, size }]`, 2 to 6), `intensity` (1, 0 to 1), `softness` (1), `drift` (1, how far the colors wander, 0 holds them), `flow` (1, how much the sky flows and folds), `silk` (0.5, folds of light), `depth` (1, how much night shows between the colors in the dark theme). Its colors are `palette.mesh` |
| `sun` | Off unless the preset has one. `intensity` (1), `x` (0.5), `y` (0.6, from the top), `size` (0.24, diameter, fraction of the height), `halo` (1), `birds` (0, a flock of that many crosses the sky now and then). With a sun up, stars only come out in the dark theme |
| `clouds` | A deck that recedes to the horizon, lit by the sun. Off unless the preset has it. `intensity` (0.9), `cover` (0.5), `scale` (1, higher = smaller clouds), `speed` (1), `towers` (1, height of the cumulus on the horizon), `ripples` (0.3, how much of the deck is a mackerel sky), `puffs` (0.5, broken cumulus floating at mid height) |
| `sea` | Water that mirrors the mesh, the sun and the clouds. Off unless the preset has it. `level` (0.26, height of the horizon), `waves` (1, 0 = a mirror), `glints` (1) |
| `daylight` | The light theme's finish, 0 to 2: `contrast` (1, richer, deeper colors in the folds and towards the edges), `sheen` (1, a pearly iridescent band sweeping across), `bokeh` (1, soft discs of light drifting up), `split` (0 to 1, default 0: hot and cold sides, the colors gather on one side of a slowly turning diagonal and the background holds the other). Only drawn while the sky is light |
| `aurora` | `intensity` (1), `position` (0.7, from 0 = bottom to 1 = top), `height` (1, how far the curtains rise), `curtains` (3, 1 to 5), `waves` (1, 0 = straight bands), `speed` (1, 0 holds them still), `streaks` (1, 0 = smooth), `tilt` (0, -1 to 1, slants them across the screen), `edge` (1, sharpness of the lower edge) |
| `rays` | `intensity` (1), `spread` (1, angular density of the beams) |
| `glow` | `intensity` (1, the light that follows the cursor, wandering on its own otherwise), `lens` (1, magnifying effect) |
| `stars` | `density` (1), `size` (1), `twinkle` (1), `parallax` (1), `flares` (true), `speed` (1, upward drift) |
| `meteors` | `frequency` (1, about one every 5 seconds) |
| `grid` | `size` (64 px), `speed` (1), `height` (0.55), `tilt` (64°), `opacity` (0.9) |
| `cursor` | `spotlight` (1), `spotlightRadius` (280), `field` (1, swirl), `fieldRadius` (170), `constellations` (true), `linkDistance` (105). `cursor: false` disables pointer tracking |

### Palette

Any CSS color works (`#hex`, `rgb()`, `hsl()`, `oklch()`, named colors). Tuples merge item by item, so `nebula: [, '#ff6ad5']` only changes the second color.

| Key | Used for |
| --- | --- |
| `background` | Base color, painted before the first frame too |
| `nebula` | `[deep, mid, highlight, accent]` cloud colors |
| `aurora` | `[lower edge, upper fade]` |
| `rays` | Light beams |
| `glow` | Roaming light, shockwaves, light sweeps |
| `stars` | Three star tints |
| `spotlight` | `[center, edge]` of the cursor spotlight |
| `mesh` | 2 to 6 colors, one per point of the `mesh` layout (default: the nebula's and the aurora's) |
| `sun` | The sun, its halo and its glints (default: the glow) |
| `clouds` | `[facing the sun, away from it]` (default: from the nebula) |
| `lines` | Constellations and click rings |
| `meteor` | Shooting stars |
| `grid` | Grid lines (alpha is honored) |

```js
createDeepSky(document.body, {
  preset: 'cosmos',
  palette: {
    dark: { nebula: ['#1a0b3d', '#3b0f70', '#ff6ad5', '#ffd166'], glow: '#ff9bd2' },
    light: { background: '#fffaf3' },
  },
});
```

### Your own gradient sky

```js
createDeepSky(document.body, {
  preset: 'sunset',
  mesh: {
    // where the colors sit, from the top left corner
    layout: [{ x: 0, y: 0 }, { x: 1, y: 0.1 }, { x: 0.5, y: 0.5, size: 0.8 }, { x: 0.8, y: 1 }],
    softness: 0.9,
    flow: 1.4,
  },
  palette: {
    light: { mesh: ['#ff5f6d', '#845ef7', '#ffc371', '#4dabf7'] },
    dark: { mesh: ['#d9304a', '#3f1fb0', '#7a1f6e', '#0f4aa0'] },
  },
});
```

The sky is vivid in both themes: put white text on it. Colors with the same index share a point, so a theme switch melts one into the other.

## Instance API

```ts
const sky = createDeepSky(element, options);

sky.set({ theme: 'light' });        // merge options, applied live
sky.set({ preset: 'mango' });       // a new preset morphs in over a second and a half
sky.set(allOptions, true);          // replace them all
sky.pulse();                        // diagonal light sweep, e.g. on route changes
sky.burst(x, y, 'shockwave');       // click effect at a point (px, relative to the container)
sky.pause();                        // stop the motion (renders a still frame)
sky.play();
sky.destroy();                      // stop, remove the layer, restore the container

sky.mode;    // 'worker' | 'main-thread' | 'css' | 'pending'
sky.ready;   // Promise, resolved after the first frame
sky.element; // the background layer
```

Also exported: `presets`, `presetNames`, `defaults`, `qualities`, `modelDefaults`, `modelShapes`, `modelMaterials`, `normalizeOptions()` (every default applied, handy for building UIs) and `mergeOptions()`.

## Recipes

**A light sweep on every route change**

```js
router.afterEach(() => sky.pulse()); // Vue Router, or any router event
```

**Follow the system theme**

```js
createDeepSky(document.body, { theme: 'auto' });
```

**A still background (print, screenshots, battery saving)**

```js
createDeepSky(document.body, { animate: false });
```

**Strict Content Security Policy.** The worker starts from a Blob URL, which needs `worker-src blob:`. If that's not an option, serve the bundled worker yourself:

```js
import workerUrl from 'deep-sky-background/worker?url'; // Vite; or copy node_modules/deep-sky-background/dist/worker.iife.js

createDeepSky(document.body, { worker: workerUrl });
```

## How it works

```mermaid
flowchart LR
  subgraph main["Main thread"]
    A["createDeepSky()"] --> B["size · pointer · clicks · theme"]
  end
  subgraph worker["Web Worker"]
    D["WebGL shader<br/>nebula · aurora · beams · light · shockwaves"]
    E["2D particles<br/>grid · stars · constellations · meteors · spotlight"]
    M["3D layer (WebGL 2, on demand)<br/>glTF · PBR · bloom · light shafts"]
  end
  B -- postMessage --> D
  B -- postMessage --> E
  B -- "glTF bytes" --> M
  D -- "sky frame" --> M
  D -- OffscreenCanvas --> F(("page"))
  E -- OffscreenCanvas --> F
  M -- OffscreenCanvas --> F
```

- **The shader** layers a domain-warped fractal noise nebula ([technique](https://iquilezles.org/articles/warp/)), three aurora curtains with vertical streaks, swaying light beams, a light that follows the cursor through a small lens, up to four simultaneous shockwaves, a light sweep, grain and a vignette. A nebula is soft by nature, so it renders at half resolution and 30 fps, then gets upscaled.
- **The particle layer** draws stars at different depths (parallax), a magnetic swirl around the cursor, constellation lines, shooting stars and a spotlight, all from pre-rendered sprites.
- **The grid** is a perspective plane projected by hand on the particle layer, with sub-pixel antialiasing so its lines glide instead of shimmering.
- **The 3D layer** is a separate script that the page hands to the worker the first time a model shows up. Every sky frame becomes a texture: metals reflect it (blurred by roughness through its mipmaps) and glass refracts it. Models are drawn into a 4× multisampled HDR target, followed by a bright pass, two blur levels, light shafts marched towards the cursor light, and tone mapping. Normal maps need no tangents: the frame comes from screen-space derivatives.
- **Fallbacks:** worker + OffscreenCanvas, then the same engine on the main thread (loaded on demand), then CSS gradients when WebGL is missing. Lost WebGL contexts are restored.

## Performance

| Quality | Shader resolution | Shader fps | Particle pixel ratio | Adaptive |
| --- | --- | --- | --- | --- |
| `low` | 0.35× | 24 | 1 | yes |
| `medium` (default) | 0.5× | 30 | 1.5 | yes |
| `high` | 0.75× | 60 | 2 | yes |
| `ultra` | 1× | 60 | 2 | no |

Particles run at 60 fps while the cursor moves and 30 fps at rest (always 60 on `high` and `ultra`). When frames get slow, the adaptive mode lowers the shader resolution down to `minScale`, then its frame rate. A long task on your page (big render, heavy JSON…) makes it back off for two seconds. Nothing renders while the sky is off-screen or the tab is hidden.

Size: 29 kB gzipped for the default entry, worker included. The main-thread engine (17 kB) is only downloaded when a fallback needs it, and the 3D layer (15 kB) when a page shows models.

## Browser support

| Browser | Rendering |
| --- | --- |
| Chrome, Edge · Firefox 105+ · Safari 17+ | Web Worker |
| Safari 15–16 | Main thread |
| No WebGL | CSS gradients + particles |

3D models need WebGL 2, available in all of the above.

## FAQ

**Does it work with SSR (Next.js, Nuxt, SvelteKit, Astro, Angular SSR)?** Yes. Importing is safe on the server; the components and the action only start in the browser. With the core API, call `createDeepSky` after mount.

**My content hides the background.** The layer sits behind the container's content, so any opaque background on that content covers it. Make those backgrounds transparent or translucent.

**Can I put it behind my whole app?** Yes: `createDeepSky(document.body)`. The layer is `position: fixed` and ignores pointer events.

## Pairs well with

[deep-glass](https://github.com/RaphaelPelerin/deep-glass) ([demo](https://deep-glass.vercel.app)), UI components made of deep glass: they bend the sky behind them. Every pane of the [Deep Sky site](https://deep-sky-omega.vercel.app) is made of it.

## Development

```bash
npm install
npm run dev          # demo and playground on http://localhost:5173
npm test             # unit tests
npm run build        # library → dist/
npm run build:demo   # site → demo/dist
npm run capture      # README images and social card (needs a local Chrome; -- --gpu is faster)
npm run sample       # the demo's sample model → demo/public/models/deep-sky-star.glb
npm run record       # 30 s demo video → .capture/deep-sky.mp4 (-- --gpu for a smooth one)
```

Contributions are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 Raphael Pelerin
