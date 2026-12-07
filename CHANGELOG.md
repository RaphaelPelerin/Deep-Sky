# Changelog

## 0.5.0 (2026-12-07)

- **No freeze while the sky starts.** Its shader is linked in the background where the browser can (`KHR_parallel_shader_compile`): on Windows, Chrome compiled it for up to 4 seconds on the GPU thread the whole page shares, and froze everything else. The sky shows as soon as it is ready.
- **`snapshot`**: a small copy of the sky (640 px on its long side, up to 30 times a second) in a hidden `canvas[data-deep-sky-snapshot]` inside the sky, which the page can read. Safari won't let a page read the sky's own canvases (it gets black), so glass that redraws what is under it to bend it, such as deep-glass mirrors on iPhone, reads this copy instead. Off by default, and nothing is copied unless it is on; `set({ snapshot })` turns it on or off later. From a worker, each frame travels as a transferred bitmap.

## 0.4.0 (2026-12-02)

- **Gradient mesh**: `mesh`, a new layer for both themes. Up to six vivid colors melt into each other, wander and flow, with folds of light like silk. Four layouts or your own points, its own colors per theme (`palette.mesh`), and a night that shows between them in the dark theme. Colors are mixed in OKLab, so hot and cold meet through a clean color instead of gray.
- **Ten presets**: five dark first (`cosmos`, `synthwave`, `ember`, `abyss` and `afterglow`, a sunset at night) and five light first (`sunset`, remade with the mesh, `mango`, a sunset, `lagoon`, `iris` and `polar`). `graphite`, `daybreak`, `blossom` and `porcelain` are gone, as are the short-lived `horizon`, `mirage` and `flamingo`: asking for one gives the closest (`renamedPresets` lists them).
- **A new preset morphs in**: `set({ preset })` blends the sky into its new look over a second and a half. Colors melt, layers fade in and out, the gradient points and the sun glide to their places, the sea rises. Other changes still apply at once, so that sliders follow the hand.
- **Sunsets**: three new layers, `sun` (a blazing glare that blooms when it touches the sea, with a flock of birds now and then), `clouds` (a deck lit by the sun with fine ripples, broken puffs and wisps, cumulus towering on the horizon) and `sea` (waves that mirror everything above), and two presets made of them, `mango` and `afterglow`. They work over any preset.
- A gradient mesh is also painted in CSS: the sky shows its colors before its first frame.
- **Faster, every preset**: the noise is read at an explicit level (`EXT_shader_texture_lod`), so the layers that are off are really skipped. Under Chrome on Windows the shader ran every branch for every pixel: a frame of `cosmos` at 1080p went from 26 to 13 ms of GPU time on an Intel HD 630, `daybreak` from 30 to 17. Clouds read their fine octaves only where they can make a difference.
- `meshColors()` and `meshLayouts` are exported.

## 0.3.0 (2026-11-23)

- **A new light theme.** A slow gradient mesh of the palette's colors, vivid and smooth, over bright paper, with the nebula as a faint marbling, instead of faint gray tints. Beams, the roaming light, shockwaves and sweeps add light, stars are white sparkles, the aurora is a soft veil, and the grain is halved. Every preset has new light colors.
- **`daylight`**, the light theme's finish: `contrast` (colors deepen in the folds and towards the edges, a colored vignette, never gray), `sheen` (a pearly, iridescent band sweeping slowly across) `bokeh` (soft discs of light with a bright rim, drifting up) and `split` (hot and cold sides: the colors keep to one side of a slowly turning diagonal, the background holds the other, the third color lights the seam). Also `<deep-sky daylight="1.5">` and a Daylight section in the playground. Skipped entirely while the sky is dark.
- **Light-first presets**: `sunset` (hot red and orange against electric blue, meeting through violet), `daybreak` (remade: peach, rose and lilac), `blossom` (cherry blossom pinks), `lagoon` (turquoise water and sunlight) and `porcelain` (warm whites and grays for product UIs). Each has a dark palette too.
- **Aurora shapes**: `height`, `curtains` (1 to 5), `waves`, `speed`, `streaks`, `tilt` and `edge`, with sliders in the playground. The defaults draw the same aurora as before. Every preset now has an aurora of its own (a fine neon band for synthwave, a slanted curtain for sunset, wide veils of light for lagoon...), and in the light theme the curtains show in full, with their streaks, edge and a glow, in vivid colors.
- **Faster**: the nebula reads its noise from a small texture (four fields per read) instead of hashing every octave, 12 reads where it computed 80 random values per pixel, with the clouds matched to the old ones. The bokeh draws all its random values from one hash, and constellation lines are drawn in one stroke per opacity, with no garbage while the pointer moves. Measured on the full 1920×1080 shader: 32 → 18 ms per frame in the dark theme, 36 → 23 ms in the light one.
- The `aurora` preset is gone (the aurora layer stays): asking for it gives `cosmos`.
- The package is published as `deep-sky-background` on npm.

## 0.2.0 (2026-10-28)

- **3D models.** `models` hangs glTF / GLB files or built-in shapes (`orb`, `knot`, `torus`, `crystal`, `gem`, `planet`, `cube`) in the sky, lit by it: the roaming light, aurora rim lights, the nebula as reflections and refraction, shockwaves that bend them and set them spinning.
- `anchor` attaches a model to an element (or a CSS selector): it scrolls with its section, sticks with a sticky one, and its `x`, `y` and `size` are relative to that box. Also `<deep-sky model-anchor="#stage">`.
- `reveal` (0–1) materializes a model, or dissolves it, smoothly: drive it from the scroll. A hidden model (`reveal: 0`) is loaded and compiled ahead of time, so it appears without a hitch. Removed models dissolve away, a new shape cross-fades with the old one.
- Shaders compile in parallel (`KHR_parallel_shader_compile`) and meshes upload ahead of time: the first 3D frame no longer freezes the sky.
- Surfaces: `auto` (the file's PBR materials and maps), `chrome`, `glass`, `hologram`, `iridescent`, `wire`, `nebula`; liquid surfaces with `morph`.
- A WebGL 2 layer with 4× MSAA, HDR, bloom and light shafts, rendered in the worker and downloaded only by pages that use it.
- `<deep-sky model="knot" model-material="glass">`, `onModelError`, and the `modelDefaults`, `modelShapes`, `modelMaterials` exports.
- The grid is drawn on the particle layer with sub-pixel antialiasing: no more flicker, 60 fps while it scrolls.

## 0.1.0 (2026-10-28)

First release.

- Render engine: WebGL nebula, aurora, light beams, roaming light with lens, shockwaves, light sweep, grain and vignette; 2D stars with parallax, swirl, constellations, shooting stars and spotlight; a perspective grid floor.
- Runs in a Web Worker on OffscreenCanvas, with main-thread and CSS fallbacks.
- Adaptive quality, long-task back-off, pause when hidden, reduced-motion support.
- Seven presets (`cosmos`, `aurora`, `ember`, `abyss`, `synthwave`, `graphite`, `daybreak`), dark and light palettes with crossfade.
- `createDeepSky()` core API, `<deep-sky>` element, React and Vue components, Svelte action, CDN build.
