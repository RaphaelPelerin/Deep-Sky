import type {
  EngineClick,
  EngineConfig,
  EngineEvent,
  EngineInit,
  EngineMessage,
  EnginePalette,
  ModelLayerApi,
  RGB,
} from './protocol';
import { FRAG, FRAG_LOD, FRAG_PLAIN, VERT } from './shader';

/**
 * The render engine: a WebGL shader (nebula, aurora, beams, light, shockwaves) and a 2D layer
 * (stars, constellations, shooting stars, spotlight, click rings).
 *
 * No DOM access: it runs in a Web Worker on OffscreenCanvases, so the page's own work and the
 * animation never slow each other down. It also runs on the main thread when workers can't.
 */

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

interface Star {
  x: number;
  y: number;
  /** depth, 0.15 (far) .. 1 (near) */
  z: number;
  vx: number;
  vy: number;
  /** impulse from the cursor and clicks, damped every frame */
  ix: number;
  iy: number;
  size: number;
  phase: number;
  tint: number;
}

interface Bird {
  x: number;
  y: number;
  vx: number;
  size: number;
  phase: number;
  beat: number;
}

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  len: number;
}

interface Ring {
  x: number;
  y: number;
  start: number;
  strong: boolean;
}

interface Near {
  x: number;
  y: number;
  d: number;
}

/** constellation lines are drawn in this many opacities: one stroke each, not one per line */
const LINK_LEVELS = 12;
/** the highest opacity a constellation line gets */
const LINK_MAX = 0.7;

const UNIFORMS = [
  'uFrame',
  'uPointer',
  'uRipples',
  'uMix',
  'uFx',
  'uDay',
  'uMeshA',
  'uMeshB',
  'uMeshP',
  'uMeshC',
  'uMeshBg',
  'uSun',
  'uSunC',
  'uClouds',
  'uCloudsB',
  'uCloudLit',
  'uCloudDim',
  'uSea',
  'uAuroraA',
  'uAuroraB',
  'uNoise',
  'uShape',
  'uBg',
  'uNeb0',
  'uNeb1',
  'uNeb2',
  'uNeb3',
  'uAur0',
  'uAur1',
  'uRays',
  'uGlow',
] as const;
type Uniform = (typeof UNIFORMS)[number];

/** shader fade-in duration (s) */
const INTRO = 2.2;

const raf: (cb: () => void) => number =
  typeof requestAnimationFrame === 'function'
    ? (cb) => requestAnimationFrame(cb)
    : (cb) => setTimeout(cb, 16) as unknown as number;
const cancelRaf: (id: number) => void =
  typeof cancelAnimationFrame === 'function'
    ? (id) => cancelAnimationFrame(id)
    : (id) => clearTimeout(id);

/** getContext on a DOM canvas or an OffscreenCanvas (signatures TypeScript can't unify) */
function context<T>(canvas: AnyCanvas, type: string, attrs?: object): T | null {
  try {
    return (canvas as unknown as { getContext(t: string, a?: object): T | null }).getContext(
      type,
      attrs,
    );
  } catch {
    return null;
  }
}

function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const css = (c: RGB) =>
  `${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)}`;

/** how long a new look takes to morph in (s) */
const MORPH = 1.6;
/** the long side of a snapshot, px */
const SNAPSHOT = 640;
/** and at most this often, s: what bends it needs no more */
const SNAPSHOT_EVERY = 0.03;
/** settings that apply at once: they are not part of the look */
const AT_ONCE = new Set(['palettes', 'models', 'scale', 'minScale', 'fps', 'adaptive', 'click', 'intro']);

/**
 * The look on its way from `a` to `b`: colors blend, layers fade in and out, points and the sun
 * glide to their new places. Numbers and lists of numbers are blended, everything else switches
 * halfway (or at once, for what is not part of the look).
 */
export function blendConfig(a: EngineConfig, b: EngineConfig, t: number): EngineConfig {
  const out = { ...b } as Record<string, unknown>;
  const from = a as unknown as Record<string, unknown>;
  for (const [key, to] of Object.entries(b)) {
    if (AT_ONCE.has(key)) continue;
    const was = from[key];
    if (typeof to === 'number' && typeof was === 'number') {
      out[key] = was + (to - was) * t;
    } else if (Array.isArray(to) && Array.isArray(was) && to.length === was.length && to.every((v) => typeof v === 'number')) {
      out[key] = to.map((v: number, i) => (was[i] as number) + (v - (was[i] as number)) * t);
    } else if (t < 0.5) {
      out[key] = was;
    }
  }
  out.palettes = {
    dark: mixPalette(a.palettes.dark, b.palettes.dark, t),
    light: mixPalette(a.palettes.light, b.palettes.light, t),
  };
  return out as unknown as EngineConfig;
}

function mixPalette(a: EnginePalette, b: EnginePalette, t: number): EnginePalette {
  const mix = (x: RGB, y: RGB): RGB => [
    x[0] + (y[0] - x[0]) * t,
    x[1] + (y[1] - x[1]) * t,
    x[2] + (y[2] - x[2]) * t,
  ];
  return {
    background: mix(a.background, b.background),
    nebula: [
      mix(a.nebula[0], b.nebula[0]),
      mix(a.nebula[1], b.nebula[1]),
      mix(a.nebula[2], b.nebula[2]),
      mix(a.nebula[3], b.nebula[3]),
    ],
    aurora: [mix(a.aurora[0], b.aurora[0]), mix(a.aurora[1], b.aurora[1])],
    mesh: a.mesh.map((c, i) => mix(c, b.mesh[i])),
    meshBase: mix(a.meshBase, b.meshBase),
    sun: mix(a.sun, b.sun),
    clouds: [mix(a.clouds[0], b.clouds[0]), mix(a.clouds[1], b.clouds[1])],
    rays: mix(a.rays, b.rays),
    glow: mix(a.glow, b.glow),
    stars: [mix(a.stars[0], b.stars[0]), mix(a.stars[1], b.stars[1]), mix(a.stars[2], b.stars[2])],
    spotlight: [mix(a.spotlight[0], b.spotlight[0]), mix(a.spotlight[1], b.spotlight[1])],
    lines: mix(a.lines, b.lines),
    meteor: mix(a.meteor, b.meteor),
    grid: [...mix([a.grid[0], a.grid[1], a.grid[2]], [b.grid[0], b.grid[1], b.grid[2]]), a.grid[3] + (b.grid[3] - a.grid[3]) * t],
  };
}

export class Engine {
  private gl: WebGLRenderingContext | null = null;
  /** WebGL renders here, then the frame is shown through a bitmaprenderer context (see initGl) */
  private off: OffscreenCanvas | null = null;
  private view: ImageBitmapRenderingContext | null = null;
  private readonly u = {} as Record<Uniform, WebGLUniformLocation | null>;
  /**
   * The shader being linked. Asking whether a program is linked makes the GPU wait for it, and the
   * GPU is shared by the whole page: a big shader takes seconds to compile on some machines (ANGLE
   * on Direct3D), which froze every page's scrolling and drawing. With KHR_parallel_shader_compile it
   * is asked only once it's done; the sky shows its CSS colors meanwhile.
   */
  private linking: { prog: WebGLProgram; vs: WebGLShader; fs: WebGLShader } | null = null;
  private parallel: { COMPLETION_STATUS_KHR: number } | null = null;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private readonly ctx: Ctx2D | null;

  private cfg: EngineConfig;
  private dark: boolean;
  /** 0 = light theme, 1 = dark theme, cross-faded */
  private darkMix: number;
  private palette: EnginePalette;
  private paletteMix = -1;
  /** a new look on its way: what was shown when it came, where it goes, since when */
  private morph: { from: EngineConfig; to: EngineConfig; start: number } | null = null;
  private animated: boolean;
  private visible = true;
  private sized = false;
  private running = false;
  private rafId = 0;
  private readonly t0 = performance.now();
  /** animation time: scaled by `speed`, frozen while paused */
  private time = 0;
  private last = 0;
  private lastGl = -1;
  private lastFx = -1;
  /** min interval between two shader frames, grows on slow machines */
  private glStep: number;
  /** shader resolution relative to CSS pixels, shrinks on slow machines */
  private glScale: number;
  private busyUntil = 0;
  private lastPointer = -99;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private spotAlpha = 0;

  /** x,y: eased light position for the shader (0..1, y up); px,py: raw pointer; sx,sy: spotlight */
  private readonly mouse = {
    x: 0.5,
    y: 0.6,
    tx: 0.5,
    ty: 0.6,
    px: -9999,
    py: -9999,
    sx: -9999,
    sy: -9999,
    inside: false,
  };
  /** 4 shockwaves × (x, y, start, strength) */
  private readonly ripples = new Float32Array(16);
  private nextRipple = 0;
  private sweepAt = 0;

  private stars: Star[] = [];
  private meteors: Meteor[] = [];
  private rings: Ring[] = [];
  private readonly near: Near[] = [];
  /** reused every frame: no garbage while the pointer moves */
  private readonly nearPool: Near[] = [];
  /** constellation segments by opacity level, x1 y1 x2 y2 each */
  private readonly links: number[][] = Array.from({ length: LINK_LEVELS }, () => []);
  private nextMeteor = 2;
  private birds: Bird[] = [];
  private nextFlock = 3;
  private sprites: AnyCanvas[] = [];
  private spriteKey = '';
  private frameTimes = 0;
  private frameCount = 0;
  private adaptAt = 0;
  private stats: boolean;
  private statsAt = 0;
  private statFx = 0;
  private statGl = 0;
  private readySent = false;
  /** 3D layer, attached when the page shows models */
  private models: ModelLayerApi | null = null;
  /** its pixel ratio, lowered by the adaptive quality */
  private modelDpr = 1;
  /**
   * Snapshots: a small copy of every frame for the page, which can't read the sky's own canvases
   * in every browser (glass that bends the sky in Safari). The last shader frame, then the whole.
   */
  private snapGl: AnyCanvas | null = null;
  private snap: AnyCanvas | null = null;
  /** when the last one went, and whether something was drawn since */
  private snapAt = -1;
  private snapDirty = false;

  constructor(
    private readonly glCanvas: AnyCanvas,
    private readonly fxCanvas: AnyCanvas,
    private readonly emit: (event: EngineEvent, transfer?: Transferable[]) => void,
    init: EngineInit,
  ) {
    this.cfg = init.config;
    this.dark = init.dark;
    this.darkMix = init.dark ? 1 : 0;
    this.palette = init.dark ? init.config.palettes.dark : init.config.palettes.light;
    this.animated = init.animated;
    this.stats = init.stats;
    this.glScale = init.config.scale;
    this.glStep = 1 / (init.config.fps + 1);
    // a ring of light rises from the bottom as the page opens
    if (init.config.intro) {
      this.ripples.set([0.5, 0.8, 0.35, 1], 0);
      this.nextRipple = 1;
    }
    if (!this.initGl()) this.fail();
    this.ctx = context<Ctx2D>(fxCanvas, '2d');
    if (init.snapshot) this.setSnapshot(true);
  }

  private setSnapshot(on: boolean) {
    if (!on) {
      this.snapGl = this.snap = null;
      return;
    }
    this.snapGl ??= makeCanvas(1, 1);
    this.snap ??= makeCanvas(1, 1);
    this.sizeSnapshot();
    this.lastGl = -1;
    if (!this.running) this.renderStatic();
  }

  /** about 640 px on the long side: glass frosts or bends it, it never shows it as is */
  private sizeSnapshot() {
    if (!this.snap || !this.snapGl) return;
    const k = Math.min(1, SNAPSHOT / Math.max(this.w, this.h));
    this.snap.width = this.snapGl.width = Math.max(1, Math.round(this.w * k));
    this.snap.height = this.snapGl.height = Math.max(1, Math.round(this.h * k));
  }

  /** keeps the shader frame just drawn, before it is handed over to the screen */
  private keepGl(frame: CanvasImageSource) {
    const s = this.snapGl;
    const g = s ? context<Ctx2D>(s, '2d') : null;
    g?.drawImage(frame, 0, 0, s!.width, s!.height);
  }

  /**
   * The sky and its particles, small, to the page: a bitmap from a worker, the canvas itself on the
   * main thread without OffscreenCanvas (the page copies it at once)
   */
  private sendSnapshot() {
    const s = this.snap;
    const g = s ? context<Ctx2D>(s, '2d') : null;
    if (!s || !g || !this.snapGl) return;
    g.clearRect(0, 0, s.width, s.height);
    g.drawImage(this.snapGl as CanvasImageSource, 0, 0);
    g.drawImage(this.fxCanvas as CanvasImageSource, 0, 0, s.width, s.height);
    if ('transferToImageBitmap' in s) {
      const frame = s.transferToImageBitmap();
      this.emit({ type: 'snapshot', frame }, [frame]);
    } else {
      this.emit({ type: 'snapshot', frame: s });
    }
  }

  handle(msg: EngineMessage) {
    switch (msg.type) {
      case 'config':
        this.setConfig(msg.config, !!msg.morph);
        break;
      case 'resize':
        this.resize(msg.w, msg.h, msg.dpr);
        break;
      case 'pointer':
        this.pointer(msg.x, msg.y, msg.inside);
        break;
      case 'click':
        this.click(msg.x, msg.y, msg.effect ?? this.cfg.click);
        break;
      case 'pulse':
        this.sweepAt = this.now();
        break;
      case 'theme':
        if (this.dark === msg.dark) break;
        this.dark = msg.dark;
        if (!this.running) this.renderStatic();
        break;
      case 'animated':
        this.animated = msg.on;
        this.sync();
        break;
      case 'visible':
        this.visible = msg.on;
        this.sync();
        break;
      case 'busy':
        this.busyUntil = this.now() + 2;
        break;
      case 'stats':
        this.stats = msg.on;
        break;
      case 'modelData':
        this.models?.load(msg.key, msg.asset);
        break;
      case 'modelPlaces':
        this.placeModels(msg.places);
        break;
      case 'snapshot':
        this.setSnapshot(msg.on);
        break;
    }
  }

  /** anchored models follow their element: only their position and size change */
  private placeModels(places: number[]) {
    this.cfg.models = this.cfg.models.map((m, i) => {
      const [x, y, size] = places.slice(i * 3, i * 3 + 3);
      return Number.isFinite(x) ? { ...m, x, y, size } : m;
    });
    this.models?.place(this.cfg.models);
    if (!this.running) this.renderStatic();
  }

  /** the 3D layer joins the loop: same clock, same lights, the sky as its backdrop */
  attachModels(layer: ModelLayerApi) {
    this.models?.destroy();
    this.models = layer;
    layer.onChange = () => {
      if (!this.running) this.renderStatic();
    };
    layer.configure(this.cfg.models);
    layer.resize(this.w, this.h, this.modelDpr);
    this.lastGl = -1;
    if (!this.running) this.renderStatic();
  }

  destroy() {
    clearTimeout(this.retry);
    this.models?.destroy();
    this.models = null;
    this.stop();
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.gl = null;
  }

  private now() {
    return (performance.now() - this.t0) / 1000;
  }

  private fail() {
    this.gl = null;
    this.emit({ type: 'glFailed' });
  }

  private markReady() {
    if (this.readySent) return;
    this.readySent = true;
    this.emit({ type: 'ready' });
  }

  // ---------- WebGL ----------

  private initGl(): boolean {
    const attrs: WebGLContextAttributes = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
    };
    let gl: WebGLRenderingContext | null = null;
    // Render into an internal OffscreenCanvas and present the frame as a bitmap: on some machines
    // the direct presentation of a WebGL canvas is throttled to ~1 fps, this path is not.
    if (typeof OffscreenCanvas !== 'undefined') {
      const off = new OffscreenCanvas(1, 1);
      gl = context<WebGLRenderingContext>(off, 'webgl', attrs);
      const view = gl ? context<ImageBitmapRenderingContext>(this.glCanvas, 'bitmaprenderer') : null;
      if (gl && view) {
        this.off = off;
        this.view = view;
      } else {
        gl = null;
      }
    }
    gl ??= context<WebGLRenderingContext>(this.glCanvas, 'webgl', attrs);
    if (!gl || !this.setupProgram(gl)) return false;

    const g = gl;
    const target = (this.off ?? this.glCanvas) as unknown as EventTarget;
    target.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.gl = null;
    });
    target.addEventListener('webglcontextrestored', () => {
      if (this.setupProgram(g)) this.gl = g;
      else this.fail();
    });
    this.gl = gl;
    return true;
  }

  /** compiles and links the shader: at once without KHR_parallel_shader_compile, else see linked() */
  private setupProgram(gl: WebGLRenderingContext): boolean {
    this.parallel = gl.getExtension('KHR_parallel_shader_compile');
    // no status is asked here: each question would wait for the compiler
    const compile = (type: number, src: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      return shader;
    };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, (gl.getExtension('EXT_shader_texture_lod') ? FRAG_LOD : FRAG_PLAIN) + FRAG);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) return false;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    this.linking = { prog, vs, fs };
    return this.parallel ? true : this.useProgram(gl);
  }

  /** true once the shader is ready to draw with; false while it is still being compiled */
  private linked(gl: WebGLRenderingContext): boolean {
    const l = this.linking;
    if (!l) return true;
    if (this.parallel && !gl.isContextLost() && !gl.getProgramParameter(l.prog, this.parallel.COMPLETION_STATUS_KHR)) {
      return false;
    }
    if (this.useProgram(gl)) return true;
    this.fail();
    return false;
  }

  private useProgram(gl: WebGLRenderingContext): boolean {
    const { prog, vs, fs } = this.linking!;
    this.linking = null;
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) {
        for (const shader of [vs, fs]) {
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn('[deep-sky]', gl.getShaderInfoLog(shader));
        }
        console.warn('[deep-sky]', gl.getProgramInfoLog(prog));
      }
      return false;
    }
    gl.useProgram(prog);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

    for (const name of UNIFORMS) this.u[name] = gl.getUniformLocation(prog, name);

    // the noise texture: 256×256 random RGBA, the same on every run (a small seeded generator)
    const size = 256;
    const data = new Uint8Array(size * size * 4);
    let seed = 0x9e3779b9;
    for (let i = 0; i < data.length; i++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      data[i] = seed & 255;
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.uniform1i(this.u.uNoise, 0);
    return true;
  }

  /** shader colors, cross-faded between the light and dark palettes */
  private shaderPalette(): EnginePalette {
    if (this.paletteMix !== this.darkMix) {
      const { dark, light } = this.cfg.palettes;
      this.palette =
        this.darkMix >= 1 ? dark : this.darkMix <= 0 ? light : mixPalette(light, dark, this.darkMix);
      this.paletteMix = this.darkMix;
    }
    return this.palette;
  }

  private renderGl(clock: number) {
    const gl = this.gl;
    if (!gl) return;
    if (!this.linked(gl)) {
      // a still sky draws itself once the shader is there
      if (!this.running) this.retry ??= setTimeout(() => {
        this.retry = undefined;
        if (!this.running) this.renderStatic();
      }, 50);
      return;
    }
    const { u, cfg, mouse: m } = this;
    const p = this.shaderPalette();
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    gl.viewport(0, 0, w, h);
    gl.uniform4f(u.uFrame, w, h, this.time, clock);
    gl.uniform4f(u.uPointer, m.x, m.y, this.darkMix, this.sweepAt);
    gl.uniform4fv(u.uRipples, this.ripples);
    gl.uniform4f(u.uMix, cfg.nebula, cfg.aurora, cfg.rays, cfg.glow);
    gl.uniform4f(u.uFx, cfg.lens, cfg.grain, cfg.vignette, cfg.shimmer);
    gl.uniform4f(u.uDay, cfg.daylight[0], cfg.daylight[1], cfg.daylight[2], cfg.daylight[3]);
    const [intensity, softness, drift, flow, silk, depth] = cfg.mesh;
    gl.uniform4f(u.uMeshA, intensity, 8.5 / (softness * softness), drift, flow);
    if (intensity > 0) {
      gl.uniform2f(u.uMeshB, silk, depth);
      gl.uniform4fv(u.uMeshP, cfg.meshPoints);
      gl.uniform3fv(u.uMeshC, p.mesh.flat());
      gl.uniform3fv(u.uMeshBg, p.meshBase);
    }
    const [sx, sy, radius, shine, halo] = cfg.sun;
    gl.uniform4f(u.uSun, sx, sy, radius, shine);
    gl.uniform4f(u.uClouds, ...cfg.clouds);
    gl.uniform2f(u.uCloudsB, cfg.cloudKinds[0], cfg.cloudKinds[1]);
    gl.uniform4f(u.uSea, cfg.sea[0], cfg.sea[1], cfg.sea[2], halo);
    gl.uniform4f(u.uSunC, p.sun[0], p.sun[1], p.sun[2], cfg.towers);
    gl.uniform3fv(u.uCloudLit, p.clouds[0]);
    gl.uniform3fv(u.uCloudDim, p.clouds[1]);
    gl.uniform4f(u.uAuroraA, ...cfg.auroraShape);
    gl.uniform4f(u.uAuroraB, cfg.auroraForm[0], cfg.auroraForm[1], cfg.auroraForm[2], 0);
    gl.uniform4f(
      u.uShape,
      cfg.nebulaScale,
      cfg.auroraPosition - 0.5,
      cfg.raysSpread,
      cfg.intro ? INTRO : 0,
    );
    gl.uniform3fv(u.uBg, p.background);
    gl.uniform3fv(u.uNeb0, p.nebula[0]);
    gl.uniform3fv(u.uNeb1, p.nebula[1]);
    gl.uniform3fv(u.uNeb2, p.nebula[2]);
    gl.uniform3fv(u.uNeb3, p.nebula[3]);
    gl.uniform3fv(u.uAur0, p.aurora[0]);
    gl.uniform3fv(u.uAur1, p.aurora[1]);
    gl.uniform3fv(u.uRays, p.rays);
    gl.uniform3fv(u.uGlow, p.glow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const models = this.models?.active ? this.models : null;
    if (this.off && this.view) {
      const frame = this.off.transferToImageBitmap();
      models?.backdrop(frame);
      if (this.snapGl) this.keepGl(frame);
      this.view.transferFromImageBitmap(frame);
    } else {
      models?.backdrop(this.glCanvas);
      if (this.snapGl) this.keepGl(this.glCanvas as CanvasImageSource);
    }
    this.statGl++;
    this.markReady();
  }

  // ---------- loop ----------

  private sync() {
    if (this.animated && this.visible) {
      this.start();
    } else {
      this.stop();
      if (!this.animated) this.renderStatic();
    }
  }

  private start() {
    if (this.running || !this.sized || !this.animated || !this.visible) return;
    this.running = true;
    this.last = this.now();
    this.statsAt = this.last;
    this.statFx = 0;
    this.statGl = 0;
    // no quality changes while the shader compiles and the page starts up
    this.adaptAt = this.last + 3;
    const frame = () => {
      if (!this.running) return;
      this.rafId = raf(frame);
      const t = this.now();
      const dt = t - this.last;
      this.last = t;
      this.time += Math.min(dt, 0.1) * this.cfg.speed;
      if (this.morph) {
        const p = Math.min(1, (t - this.morph.start) / MORPH);
        const e = p * p * (3 - 2 * p);
        this.cfg = p >= 1 ? this.morph.to : blendConfig(this.morph.from, this.morph.to, e);
        this.paletteMix = -1;
        if (p >= 1) this.morph = null;
      }
      const busy = t < this.busyUntil;
      const active = t - this.lastPointer < 5;
      // particles: 60 fps while the pointer moves, the grid scrolls (30 fps makes it judder)
      // or on high quality, 30 otherwise; shader: the configured rate, 12 fps while the page is busy
      const scrolling = (this.cfg.grid > 0 && this.cfg.gridSpeed > 0) || !!this.models?.active;
      const fxStep = !busy && (active || scrolling || this.cfg.fps > 45) ? 1 / 62 : 1 / 31;
      if (t - this.lastFx >= fxStep) {
        const k = Math.min(0.05, Math.max(0.001, t - this.lastFx)) * 60;
        this.lastFx = t;
        this.step(k);
        this.renderFx(t, k);
        this.renderModels(t);
      }
      if (t - this.lastGl >= (busy ? 1 / 12 : this.glStep)) {
        this.lastGl = t;
        this.renderGl(t);
      }
      if (this.lastFx === t || this.lastGl === t) this.snapDirty = true;
      if (this.snap && this.snapDirty && t - this.snapAt >= SNAPSHOT_EVERY) {
        this.snapAt = t;
        this.snapDirty = false;
        this.sendSnapshot();
      }
      this.adapt(t, dt);
      this.report(t);
    };
    this.rafId = raf(frame);
  }

  private stop() {
    this.running = false;
    cancelRaf(this.rafId);
  }

  private renderStatic() {
    if (!this.sized) return;
    this.darkMix = this.dark ? 1 : 0;
    this.mouse.x = 0.5;
    this.mouse.y = 0.6;
    this.spotAlpha = 0;
    // a clock past the intro and any shockwave
    const clock = this.now() + 100;
    this.renderGl(clock);
    this.renderFx(clock, 0);
    this.renderModels(clock);
    this.sendSnapshot();
  }

  private renderModels(clock: number) {
    const models = this.models;
    if (!models?.active) return;
    const m = this.mouse;
    models.render({
      time: this.time,
      clock,
      light: [m.x, m.y],
      ripples: this.ripples,
      sweepAt: this.sweepAt,
      palette: this.shaderPalette(),
      dark: this.darkMix,
      glow: this.cfg.glow,
      animated: this.running,
    });
  }

  private step(k: number) {
    const m = this.mouse;
    // without a pointer, the light wanders on its own
    if (!m.inside) {
      m.tx = 0.5 + 0.32 * Math.sin(this.time * 0.11);
      m.ty = 0.62 + 0.18 * Math.sin(this.time * 0.17 + 1);
    }
    const ease = 1 - Math.pow(0.93, k);
    m.x += (m.tx - m.x) * ease;
    m.y += (m.ty - m.y) * ease;
    const target = this.dark ? 1 : 0;
    this.darkMix += (target - this.darkMix) * (1 - Math.pow(0.9, k));
    if (Math.abs(target - this.darkMix) < 0.002) this.darkMix = target;
  }

  /** slow machine (< 40 fps): lower the shader resolution first, then its frame rate */
  private adapt(t: number, dt: number) {
    if (!this.cfg.adaptive) return;
    // a frame over 250 ms means a throttled tab or window, not a slow GPU
    if (dt < 0.25) {
      this.frameTimes += dt;
      this.frameCount++;
    }
    if (t - this.adaptAt < 1.5) return;
    const count = this.frameCount;
    const avg = count ? this.frameTimes / count : 0;
    this.frameTimes = 0;
    this.frameCount = 0;
    this.adaptAt = t;
    if (count < 20 || avg <= 1 / 40) return;
    // the 3D layer is the heaviest: its resolution goes down first, to 1 px per CSS px
    if (this.models?.active && this.modelDpr > 1.01) {
      this.modelDpr = Math.max(1, this.modelDpr * 0.75);
      this.models.resize(this.w, this.h, this.modelDpr);
    } else if (this.glScale > this.cfg.minScale + 0.01) {
      this.glScale = Math.max(this.cfg.minScale, this.glScale * 0.7);
      this.applySize();
    } else if (this.glStep < 1 / 15) {
      this.glStep += 1 / 60;
    }
  }

  private report(t: number) {
    if (!this.stats) return;
    const span = t - this.statsAt;
    if (span < 1) return;
    this.emit({
      type: 'stats',
      fps: Math.round(this.statFx / span),
      shaderFps: Math.round(this.statGl / span),
      scale: Math.round(this.glScale * 100) / 100,
      particles: this.stars.length,
    });
    this.statsAt = t;
    this.statFx = 0;
    this.statGl = 0;
  }

  private setConfig(cfg: EngineConfig, morph = false) {
    const prev = this.cfg;
    // what is on screen now, even halfway through another change
    const shown = this.cfg;
    this.morph = null;
    this.cfg = cfg;
    this.paletteMix = -1;
    const tints = (c: EngineConfig) =>
      JSON.stringify([c.palettes.dark.stars, c.palettes.dark.meteor, c.palettes.light.stars, c.palettes.light.meteor]);
    if (tints(cfg) !== tints(prev)) this.spriteKey = '';
    if (cfg.scale !== prev.scale || cfg.minScale !== prev.minScale) {
      this.glScale = cfg.scale;
      if (this.sized) this.applySize();
    }
    if (cfg.fps !== prev.fps) this.glStep = 1 / (cfg.fps + 1);
    if (cfg.meteors !== prev.meteors) this.nextMeteor = this.time + 0.5;
    this.models?.configure(cfg.models);
    if (this.sized) this.fitStars();
    if (!this.running) {
      this.renderStatic();
    } else if (morph) {
      // a running sky morphs into its new look instead of jumping
      this.morph = { from: shown, to: cfg, start: this.now() };
      this.cfg = blendConfig(shown, cfg, 0);
    }
  }

  private resize(w: number, h: number, dpr: number) {
    const sx = Math.max(1, w) / this.w;
    const sy = Math.max(1, h) / this.h;
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.dpr = dpr;
    this.modelDpr = dpr;
    this.applySize();
    if (this.sized) {
      for (const s of this.stars) {
        s.x *= sx;
        s.y *= sy;
      }
    }
    this.fitStars();
    if (!this.sized) {
      this.sized = true;
      this.sync();
    } else if (!this.running) {
      this.renderStatic();
    }
  }

  private applySize() {
    const gw = Math.max(1, Math.round(this.w * this.glScale));
    const gh = Math.max(1, Math.round(this.h * this.glScale));
    this.glCanvas.width = gw;
    this.glCanvas.height = gh;
    if (this.off) {
      this.off.width = gw;
      this.off.height = gh;
    }
    this.fxCanvas.width = Math.max(1, Math.round(this.w * this.dpr));
    this.fxCanvas.height = Math.max(1, Math.round(this.h * this.dpr));
    this.ctx?.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.models?.resize(this.w, this.h, this.modelDpr);
    this.sizeSnapshot();
  }

  private pointer(x: number, y: number, inside: boolean) {
    const m = this.mouse;
    m.inside = inside;
    if (!inside) return;
    if (m.sx < -1000) {
      m.sx = x;
      m.sy = y;
    }
    m.px = x;
    m.py = y;
    m.tx = x / this.w;
    m.ty = 1 - y / this.h;
    this.lastPointer = this.now();
  }

  /** click: a ring, a shockwave in the shader (strong effect) and nearby stars pushed away */
  private click(x: number, y: number, effect: EngineClick) {
    if (!this.running || effect === 'none') return;
    const now = this.now();
    const strong = effect === 'shockwave';
    if (this.rings.length < 24) this.rings.push({ x, y, start: now, strong });
    if (strong) {
      this.ripples.set([x / this.w, 1 - y / this.h, now, 1], (this.nextRipple++ % 4) * 4);
    }
    const reach = strong ? 260 : 160;
    const force = strong ? 6 : 2.2;
    for (const s of this.stars) {
      const dx = s.x - x;
      const dy = s.y - y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d > reach) continue;
      const f = (1 - d / reach) * force;
      s.ix += (dx / d) * f;
      s.iy += (dy / d) * f;
    }
  }

  // ---------- particles ----------

  private fitStars() {
    const base = Math.min(220, Math.max(70, (this.w * this.h) / 8000));
    const count = Math.round(base * this.cfg.stars);
    while (this.stars.length < count) this.stars.push(this.newStar(true));
    if (this.stars.length > count) this.stars.length = count;
  }

  private newStar(anywhere: boolean): Star {
    const z = 0.15 + Math.pow(Math.random(), 1.5) * 0.85;
    return {
      x: Math.random() * this.w,
      y: anywhere ? Math.random() * this.h : this.h + 10,
      z,
      vx: (Math.random() - 0.5) * 0.1 * z,
      vy: -(0.05 + Math.random() * 0.25) * z,
      ix: 0,
      iy: 0,
      size: 0.5 + z * 1.6,
      phase: Math.random() * Math.PI * 2,
      tint: Math.floor(Math.random() * 3),
    };
  }

  /** one pre-rendered halo per tint: drawImage is much cheaper than a gradient per particle */
  private buildSprites(pal: EnginePalette, key: string) {
    this.sprites = [...pal.stars, pal.meteor].map((color) => {
      const c = makeCanvas(64, 64);
      const g = context<Ctx2D>(c, '2d');
      if (g) {
        const rgb = css(color);
        const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, `rgba(${rgb},1)`);
        grad.addColorStop(0.12, `rgba(${rgb},0.85)`);
        grad.addColorStop(0.35, `rgba(${rgb},0.2)`);
        grad.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
      }
      return c;
    });
    this.spriteKey = key;
  }

  /**
   * Perspective floor, projected by hand: a plane tilted back around the bottom edge, seen
   * through `perspective(700px)`. Drawn with sub-pixel coverage so lines glide instead of
   * blinking (a CSS 3D layer samples its 1px lines without filtering).
   */
  private renderGrid(ctx: Ctx2D, pal: EnginePalette) {
    const cfg = this.cfg;
    const { w, h } = this;
    const [cr, cg, cb, ca] = pal.grid;
    const color = `${Math.round(cr * 255)},${Math.round(cg * 255)},${Math.round(cb * 255)}`;
    const alpha = ca * cfg.grid;
    if (alpha <= 0) return;
    const size = cfg.gridSize;
    const tilt = (cfg.gridTilt * Math.PI) / 180;
    const sin = Math.sin(tilt);
    const cos = Math.cos(tilt);
    const d = 700;
    // v: distance from the bottom edge along the plane; lines fade out at 80% of its height
    const far = cfg.gridHeight * h * 0.8;
    const scale = (v: number) => d / (d + v * sin);
    const yAt = (v: number) => h - v * cos * scale(v);
    const top = yAt(far);
    if (h - top < 1) return;

    const fade = ctx.createLinearGradient(0, h, 0, top);
    for (let i = 0; i <= 8; i++) {
      const v = (far * i) / 8;
      fade.addColorStop((h - yAt(v)) / (h - top), `rgba(${color},${alpha * (1 - i / 8)})`);
    }

    // rails: quads that narrow with distance, 1 px wide at the bottom edge
    const sFar = scale(far);
    ctx.globalAlpha = 1;
    ctx.fillStyle = fade;
    ctx.beginPath();
    const half = Math.ceil(w / size);
    for (let j = -half; j <= half; j++) {
      const x = j * size;
      const xb = w / 2 + x;
      const xt = w / 2 + x * sFar;
      if (Math.max(xb, xt) < -1 || Math.min(xb, xt) > w + 1) continue;
      ctx.moveTo(xb - 0.5, h);
      ctx.lineTo(xb + 0.5, h);
      ctx.lineTo(xt + 0.5 * sFar, top);
      ctx.lineTo(xt - 0.5 * sFar, top);
      ctx.closePath();
    }
    ctx.fill();

    // crossbars: scroll towards the viewer (26.7 px/s at speed 1, like the old CSS floor)
    const offset = (this.time * 26.67 * cfg.gridSpeed) % size;
    for (let v = (size - offset) % size; v < far; v += size) {
      const s = scale(v);
      // screen thickness of a 1 px line at this depth, and the gap to the next one
      const thick = cos * s * s;
      const gap = thick * size;
      const a = alpha * (1 - v / far) * Math.min(1, thick) * Math.min(1, gap / 4);
      if (a < 0.002) continue;
      ctx.fillStyle = `rgba(${color},${a})`;
      const t = Math.max(1, thick);
      ctx.fillRect(0, yAt(v) - t / 2, w, t);
    }
  }

  /** a few birds gliding far away, flapping now and then; a new flock every half minute */
  private renderBirds(ctx: Ctx2D, k: number, pal: EnginePalette) {
    const pace = k * Math.max(0, this.cfg.speed);
    if (k > 0 && this.time > this.nextFlock && !this.birds.length) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const n = Math.max(1, Math.round(this.cfg.birds * (0.6 + Math.random() * 0.8)));
      const y = this.h * (0.2 + Math.random() * 0.35);
      const scale = Math.min(1.4, Math.max(0.7, this.h / 800));
      for (let i = 0; i < n; i++) {
        // a loose V
        const row = Math.ceil(i / 2);
        const side = i % 2 ? 1 : -1;
        this.birds.push({
          x: (dir > 0 ? -40 : this.w + 40) - dir * row * (26 + Math.random() * 14) * scale,
          y: y + side * row * (14 + Math.random() * 10) * scale + Math.random() * 6,
          vx: dir * (0.55 + Math.random() * 0.1) * scale,
          size: (6 + Math.random() * 3) * scale,
          phase: Math.random() * 6.3,
          beat: 0.16 + Math.random() * 0.05,
        });
      }
      this.nextFlock = this.time + 22 + Math.random() * 18;
    }
    // dark against the sky by day, against the glow at night
    const [r, g, b] = pal.clouds[1];
    const ink = this.darkMix > 0.5 ? 'rgb(8,4,14)' : `rgb(${Math.round(r * 90)},${Math.round(g * 70)},${Math.round(b * 110)})`;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.82;
    ctx.strokeStyle = ink;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = this.birds.length - 1; i >= 0; i--) {
      const bird = this.birds[i];
      bird.x += bird.vx * pace;
      bird.phase += bird.beat * pace;
      bird.y += Math.sin(bird.phase * 0.21) * 0.05 * pace;
      if (bird.x < -120 || bird.x > this.w + 120) {
        this.birds.splice(i, 1);
        continue;
      }
      // they flap a few times, then glide
      const flap = Math.sin(bird.phase) * (Math.sin(bird.phase * 0.18) > -0.2 ? 1 : 0.25);
      const s = bird.size;
      const tip = -flap * s * 0.55;
      ctx.lineWidth = Math.max(1, s * 0.16);
      ctx.beginPath();
      ctx.moveTo(bird.x - s, bird.y + tip);
      ctx.quadraticCurveTo(bird.x - s * 0.45, bird.y - s * 0.32 + tip * 0.3, bird.x, bird.y + s * 0.08);
      ctx.quadraticCurveTo(bird.x + s * 0.45, bird.y - s * 0.32 + tip * 0.3, bird.x + s, bird.y + tip);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = this.darkMix > 0.5 ? 'lighter' : 'source-over';
  }

  private renderFx(clock: number, k: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const cfg = this.cfg;
    const dark = this.darkMix > 0.5;
    const pal = dark ? cfg.palettes.dark : cfg.palettes.light;
    const key = dark ? 'dark' : 'light';
    if (this.spriteKey !== key) this.buildSprites(pal, key);

    ctx.clearRect(0, 0, this.w, this.h);
    ctx.globalCompositeOperation = 'source-over';
    if (cfg.grid > 0) this.renderGrid(ctx, pal);
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    const strength = dark ? 1 : 0.9;
    const m = this.mouse;

    // spotlight under the cursor: lights the background and shows through glassy UIs
    if (k > 0) {
      const on = m.inside && cfg.spotlight > 0 ? 1 : 0;
      this.spotAlpha += (on - this.spotAlpha) * (1 - Math.pow(0.85, k));
      const follow = 1 - Math.pow(0.55, k);
      m.sx += (m.px - m.sx) * follow;
      m.sy += (m.py - m.sy) * follow;
    }
    if (this.spotAlpha > 0.01 && cfg.spotlight > 0) {
      const a = this.spotAlpha * cfg.spotlight;
      const r = cfg.spotlightRadius;
      const [inner, outer] = pal.spotlight;
      const spot = ctx.createRadialGradient(m.sx, m.sy, 0, m.sx, m.sy, r);
      spot.addColorStop(0, `rgba(${css(inner)},${(dark ? 0.45 : 0.3) * a})`);
      spot.addColorStop(dark ? 0.35 : 0.4, `rgba(${css(outer)},${(dark ? 0.16 : 0.1) * a})`);
      spot.addColorStop(1, `rgba(${css(outer)},0)`);
      ctx.globalAlpha = 1;
      ctx.fillStyle = spot;
      ctx.fillRect(m.sx - r, m.sy - r, r * 2, r * 2);
    }

    // stars: parallax with the light, swirl around the cursor like iron filings
    const par = 46 * cfg.parallax;
    const offX = (m.x - 0.5) * -par;
    const offY = (m.y - 0.5) * par;
    const damp = Math.pow(0.94, k);
    const drift = k * cfg.starSpeed * cfg.speed;
    const swirl = m.inside && k > 0 && cfg.field > 0;
    const reach = cfg.fieldRadius;
    const near = this.near;
    near.length = 0;
    const size = 5 * cfg.starSize;
    const twinkle = cfg.twinkle * 0.45;
    // a sun in the sky: stars come out with the night only, and stay out of the sea
    const starDay = cfg.sun[3] > 0 ? this.darkMix : 1;
    const seaTop = cfg.sea[0] > 0 ? this.h * (1 - cfg.sea[0]) : Infinity;

    for (const s of this.stars) {
      const x = s.x + offX * s.z;
      const y = s.y + offY * s.z;
      if (swirl) {
        const dx = x - m.px;
        const dy = y - m.py;
        const d2 = dx * dx + dy * dy;
        if (d2 < reach * reach) {
          const d = Math.sqrt(d2) || 1;
          const f = (1 - d / reach) * s.z * k * cfg.field;
          s.ix += ((-dy / d) * 0.32 + (dx / d) * 0.1) * f;
          s.iy += ((dx / d) * 0.32 + (dy / d) * 0.1) * f;
          if (cfg.constellations) {
            const n = (this.nearPool[near.length] ??= { x: 0, y: 0, d: 0 });
            n.x = x;
            n.y = y;
            n.d = d;
            near.push(n);
          }
        }
      }
      s.ix *= damp;
      s.iy *= damp;
      s.x += s.vx * drift + s.ix * k;
      s.y += s.vy * drift + s.iy * k;
      if (s.y < -20 || s.y > this.h + 20 || s.x < -40 || s.x > this.w + 40) {
        Object.assign(s, this.newStar(false));
      }

      const tw = 1 - twinkle * (1 - Math.sin(this.time * (1.2 + s.z * 1.5) + s.phase));
      const r = s.size * size;
      const alpha = (0.2 + 0.8 * s.z) * tw * strength * (y > seaTop ? 0 : starDay);
      const sprite = this.sprites[s.tint];
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
      // the nearest stars get a cross flare
      if (cfg.flares && s.z > 0.88) {
        const len = r * 1.8 * tw;
        ctx.globalAlpha = alpha * 0.55;
        ctx.drawImage(sprite, x - len, y - 0.6, len * 2, 1.2);
        ctx.drawImage(sprite, x - 0.6, y - len, 1.2, len * 2);
      }
    }

    // constellation lines around the cursor, gathered by opacity: one stroke per level
    if (near.length) {
      const link = cfg.linkDistance;
      const links = this.links;
      for (const level of links) level.length = 0;
      const add = (alpha: number, x1: number, y1: number, x2: number, y2: number) => {
        const level = Math.round((alpha / LINK_MAX) * (LINK_LEVELS - 1));
        if (level > 0) links[Math.min(LINK_LEVELS - 1, level)].push(x1, y1, x2, y2);
      };
      for (let i = 0; i < near.length; i++) {
        const a = near[i];
        const fa = 1 - a.d / reach;
        add(fa * 0.35, a.x, a.y, m.px, m.py);
        for (let j = i + 1; j < near.length; j++) {
          const b = near[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > link * link) continue;
          add((1 - Math.sqrt(d2) / link) * fa * LINK_MAX, a.x, a.y, b.x, b.y);
        }
      }
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = `rgb(${css(pal.lines)})`;
      for (let l = 1; l < LINK_LEVELS; l++) {
        const segs = links[l];
        if (!segs.length) continue;
        ctx.globalAlpha = (l / (LINK_LEVELS - 1)) * LINK_MAX * strength;
        ctx.beginPath();
        for (let i = 0; i < segs.length; i += 4) {
          ctx.moveTo(segs[i], segs[i + 1]);
          ctx.lineTo(segs[i + 2], segs[i + 3]);
        }
        ctx.stroke();
      }
    }

    if (cfg.birds > 0) this.renderBirds(ctx, k, pal);

    // shooting stars
    if (k > 0 && cfg.meteors > 0 && this.time > this.nextMeteor) {
      this.nextMeteor = this.time + (2.5 + Math.random() * 4.5) / cfg.meteors;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const angle = (0.35 + Math.random() * 0.35) * Math.PI * 0.5;
      const speed = 9 + Math.random() * 7;
      this.meteors.push({
        x: this.w * (0.15 + Math.random() * 0.7),
        y: this.h * Math.random() * 0.35,
        vx: Math.cos(angle) * speed * dir,
        vy: Math.sin(angle) * speed,
        life: 1,
        len: 140 + Math.random() * 180,
      });
    }
    const pace = k * Math.max(0, cfg.speed);
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const me = this.meteors[i];
      me.x += me.vx * pace;
      me.y += me.vy * pace;
      me.life -= 0.013 * pace;
      if (me.life <= 0) {
        this.meteors.splice(i, 1);
        continue;
      }
      const v = Math.hypot(me.vx, me.vy);
      const tx = me.x - (me.vx / v) * me.len;
      const ty = me.y - (me.vy / v) * me.len;
      const head = css(pal.meteor);
      const grad = ctx.createLinearGradient(tx, ty, me.x, me.y);
      grad.addColorStop(0, `rgba(${head},0)`);
      grad.addColorStop(1, `rgba(${head},${0.9 * me.life})`);
      ctx.globalAlpha = strength;
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(me.x, me.y);
      ctx.stroke();
      ctx.globalAlpha = me.life * strength;
      ctx.drawImage(this.sprites[3], me.x - 9, me.y - 9, 18, 18);
    }

    // click rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      const p = (clock - ring.start) / (ring.strong ? 1.1 : 0.9);
      if (p >= 1 || p < 0) {
        this.rings.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = `rgb(${css(pal.lines)})`;
      ctx.globalAlpha = (1 - p) * (ring.strong ? 0.5 : 0.35) * strength;
      ctx.lineWidth = (ring.strong ? 1.8 : 1.2) * (1 - p) + 0.3;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, (1 - Math.pow(1 - p, 3)) * (ring.strong ? 190 : 110), 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    this.statFx++;
    if (!this.linking) this.markReady();
  }
}
