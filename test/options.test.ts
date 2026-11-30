import { describe, expect, it } from 'vitest';
import { toOklab } from '../src/color';
import { mergeOptions, meshColors, meshLayouts, normalizeOptions, qualities, toEngineConfig } from '../src/options';
import { presetNames, presets } from '../src/presets';

describe('normalizeOptions', () => {
  it('starts from the cosmos preset and the defaults', () => {
    const r = normalizeOptions();
    expect(r.preset).toBe('cosmos');
    expect(r.theme).toBe('dark');
    expect(r.nebula).toEqual({ enabled: true, intensity: 1, scale: 1, shimmer: 0.22 });
    expect(r.quality).toEqual(qualities.medium);
    expect(r.palette.dark).toEqual(presets.cosmos.palette.dark);
  });

  it('applies the preset, then the options', () => {
    const r = normalizeOptions({ preset: 'abyss', aurora: { position: 0.5 } });
    expect(r.preset).toBe('abyss');
    expect(r.aurora).toEqual({
      enabled: true,
      intensity: 0.5,
      position: 0.5,
      height: 2,
      speed: 0.7,
      waves: 0.6,
      curtains: 2,
      streaks: 0.3,
      tilt: 0,
      edge: 1,
    });
    expect(r.grid.enabled).toBe(false);
  });

  it('shapes the aurora, within bounds', () => {
    const cfg = toEngineConfig(normalizeOptions({ aurora: { curtains: 9, tilt: -3, height: 2, streaks: 0 } }));
    expect(cfg.auroraForm).toEqual([5, -1, 1]);
    expect(cfg.auroraShape).toEqual([2, 1, 1, 0]);
    expect(toEngineConfig(normalizeOptions({ aurora: { curtains: 0.2 } })).auroraForm[0]).toBe(1);
  });

  it('takes the theme of a light-first preset unless told otherwise', () => {
    expect(normalizeOptions({ preset: 'mango' }).theme).toBe('light');
    expect(normalizeOptions({ preset: 'mango', theme: 'dark' }).theme).toBe('dark');
    for (const name of ['sunset', 'mango', 'lagoon', 'iris', 'polar'] as const) {
      expect(normalizeOptions({ preset: name }).theme).toBe('light');
    }
    for (const name of ['cosmos', 'synthwave', 'ember', 'abyss', 'afterglow'] as const) {
      expect(normalizeOptions({ preset: name }).theme).toBe('dark');
    }
  });

  it('falls back to cosmos for a preset that no longer exists', () => {
    // 'aurora' was a preset until 0.3.0
    const r = normalizeOptions({ preset: 'aurora' as never });
    expect(r.preset).toBe('cosmos');
  });

  it('ten presets, five dark first and five light first, and the removed ones give the closest', () => {
    expect(presetNames).toHaveLength(10);
    expect(presetNames.filter((n) => presets[n].theme === 'light')).toHaveLength(5);
    expect(normalizeOptions({ preset: 'flamingo' as never }).preset).toBe('mango');
    expect(normalizeOptions({ preset: 'porcelain' as never }).palette).toEqual(normalizeOptions({ preset: 'polar' }).palette);
  });

  it('finishes the light theme with daylight, per preset, and turns it off', () => {
    expect(normalizeOptions().daylight).toEqual({ enabled: true, contrast: 1, sheen: 1, bokeh: 1, split: 0 });
    expect(normalizeOptions({ preset: 'polar' }).daylight).toMatchObject({ contrast: 0.5, sheen: 0.3 });
    expect(normalizeOptions({ daylight: { bokeh: 2 } }).daylight).toMatchObject({ enabled: true, bokeh: 2, sheen: 1 });
    const off = normalizeOptions({ daylight: false });
    expect(off.daylight.enabled).toBe(false);
    expect(toEngineConfig(off).daylight).toEqual([0, 0, 0, 0]);
    expect(toEngineConfig(normalizeOptions({ daylight: { sheen: 9 } })).daylight[1]).toBe(2);
  });

  it('switches layers with booleans and keeps their settings', () => {
    const off = normalizeOptions({ preset: 'synthwave', grid: false });
    expect(off.grid.enabled).toBe(false);
    expect(off.grid.size).toBe(56);
    expect(normalizeOptions({ preset: 'abyss', grid: true }).grid.enabled).toBe(true);
    expect(normalizeOptions({ preset: 'abyss', grid: { size: 32 } }).grid).toMatchObject({
      enabled: true,
      size: 32,
    });
    expect(normalizeOptions({ stars: { enabled: false, density: 2 } }).stars).toMatchObject({
      enabled: false,
      density: 2,
    });
  });

  it('ignores undefined values instead of erasing defaults', () => {
    expect(normalizeOptions({ nebula: { intensity: undefined } }).nebula.intensity).toBe(1);
    expect(normalizeOptions({ speed: undefined }).speed).toBe(1);
  });

  it('merges palette tuples item by item', () => {
    // eslint-disable-next-line no-sparse-arrays
    const r = normalizeOptions({ palette: { dark: { nebula: [, '#ff00ff'] as never, glow: 'red' } } });
    const base = presets.cosmos.palette.dark;
    expect(r.palette.dark.nebula).toEqual([base.nebula[0], '#ff00ff', base.nebula[2], base.nebula[3]]);
    expect(r.palette.dark.glow).toBe('red');
    expect(r.palette.light).toEqual(presets.cosmos.palette.light);
  });

  it('never shares arrays with the presets', () => {
    const r = normalizeOptions({ preset: 'ember' });
    r.palette.dark.nebula[0] = '#000000';
    expect(presets.ember.palette.dark.nebula[0]).not.toBe('#000000');
  });

  it('resolves quality presets and custom objects', () => {
    expect(normalizeOptions({ quality: 'ultra' }).quality).toEqual(qualities.ultra);
    expect(normalizeOptions({ quality: { fps: 60 } }).quality).toEqual({ ...qualities.medium, fps: 60 });
  });

  it('accepts a custom preset object', () => {
    const r = normalizeOptions({ preset: { ...presets.ember, speed: 2 } });
    expect(r.preset).toBeUndefined();
    expect(r.speed).toBe(2);
    expect(r.palette.dark.background).toBe(presets.ember.palette.dark.background);
  });

  it('has a complete palette for every preset and theme', () => {
    for (const name of presetNames) {
      for (const theme of ['dark', 'light'] as const) {
        const p = presets[name].palette[theme];
        expect(p.nebula, `${name} ${theme}`).toHaveLength(4);
        expect(p.aurora).toHaveLength(2);
        expect(p.stars).toHaveLength(3);
        expect(p.spotlight).toHaveLength(2);
      }
    }
  });
});

describe('mesh', () => {
  it('is off by default, on with its preset or an object', () => {
    expect(toEngineConfig(normalizeOptions()).mesh[0]).toBe(0);
    expect(toEngineConfig(normalizeOptions({ preset: 'sunset' })).mesh[0]).toBe(1);
    expect(normalizeOptions({ mesh: { drift: 2 } }).mesh).toMatchObject({ enabled: true, drift: 2, layout: 'diagonal' });
    expect(toEngineConfig(normalizeOptions({ preset: 'sunset', mesh: false })).mesh[0]).toBe(0);
  });

  it('takes its colors from the nebula and the aurora when the palette has none', () => {
    const { dark } = presets.cosmos.palette;
    expect(meshColors(dark)).toEqual([...dark.nebula, ...dark.aurora]);
    expect(meshColors(presets.iris.palette.light)).toHaveLength(6);
  });

  it('accepts points, flips them, clamps them and counts the colors', () => {
    const c = toEngineConfig(
      normalizeOptions({
        mesh: { layout: [{ x: 0.2, y: 0.25 }, { x: 9, y: 1, size: 99 }, { x: 0.5, y: 0.5 }] },
        palette: { dark: { mesh: ['#f00', '#00f'] }, light: { mesh: ['#f00', '#00f'] } },
      }),
    );
    expect(c.meshPoints).toHaveLength(24);
    expect(c.meshPoints.slice(0, 8)).toEqual([0.2, 0.75, 1, 1, 2, 0, 3, 1]);
    // two colors: the third point is not used
    expect(c.meshPoints[11]).toBe(0);
    expect(c.palettes.dark.mesh).toHaveLength(6);
  });

  it('merges colors one by one over a preset, without touching it', () => {
    const r = normalizeOptions({ preset: 'iris', palette: { light: { mesh: ['#123456'] } } });
    expect(r.palette.light.mesh?.[0]).toBe('#123456');
    expect(r.palette.light.mesh?.slice(1)).toEqual(presets.iris.palette.light.mesh?.slice(1));
    expect(presets.iris.palette.light.mesh?.[0]).not.toBe('#123456');
  });

  it('falls back to a layout it knows', () => {
    const c = toEngineConfig(normalizeOptions({ mesh: { layout: 'nope' as never } }));
    expect(c.meshPoints.slice(0, 2)).toEqual([0, 1 - meshLayouts.diagonal[0].y]);
  });
});

describe('sun, clouds and sea', () => {
  it('are off by default, on with a sunset', () => {
    const c = toEngineConfig(normalizeOptions());
    expect([c.sun[3], c.clouds[0], c.sea[0]]).toEqual([0, 0, 0]);
    const s = toEngineConfig(normalizeOptions({ preset: 'mango' }));
    expect(s.sun[3]).toBe(1);
    expect(s.clouds[0]).toBeGreaterThan(0);
    expect(s.sea[0]).toBe(0.22);
    // they ignore the pointer
    expect([s.glow, s.lens, s.spotlight, s.field, s.parallax, s.click]).toEqual([0, 0, 0, 0, 0, 'none']);
    expect(toEngineConfig(normalizeOptions({ preset: 'mango', sea: false })).sea[0]).toBe(0);
  });

  it('turn on over any preset, with colors from its palette', () => {
    const c = toEngineConfig(normalizeOptions({ preset: 'cosmos', sun: { y: 0.25, size: 9 }, sea: true }));
    expect(c.sun.slice(1, 4)).toEqual([0.75, 0.5, 1]);
    expect(c.sea[0]).toBe(0.26);
    expect(c.palettes.dark.sun).toEqual(c.palettes.dark.glow);
    expect(c.palettes.dark.clouds[1]).toEqual(c.palettes.dark.nebula[0]);
  });

  it('mix their kinds of cloud, and count their birds', () => {
    expect(toEngineConfig(normalizeOptions({ preset: 'mango' })).cloudKinds).toEqual([0.2, 0.85]);
    expect(toEngineConfig(normalizeOptions({ clouds: { ripples: 5, puffs: -1 } })).cloudKinds).toEqual([1, 0]);
    expect(toEngineConfig(normalizeOptions({ preset: 'afterglow' })).birds).toBe(6);
    expect(toEngineConfig(normalizeOptions({ preset: 'afterglow', sun: false })).birds).toBe(0);
  });
});

describe('toOklab', () => {
  it('matches known values', () => {
    const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 3));
    near(toOklab([1, 1, 1]), [1, 0, 0]);
    near(toOklab([1, 0, 0]), [0.628, 0.2249, 0.1258]);
    near(toOklab([0, 0, 0]), [0, 0, 0]);
  });
});

describe('mergeOptions', () => {
  it('merges layers and palettes, replaces the rest', () => {
    const merged = mergeOptions(
      { preset: 'abyss', nebula: { intensity: 2 }, palette: { dark: { glow: '#fff' } } },
      { preset: 'ember', nebula: { scale: 3 }, palette: { light: { glow: '#000' } }, speed: 2 },
    );
    expect(merged).toEqual({
      preset: 'ember',
      nebula: { intensity: 2, scale: 3 },
      palette: { dark: { glow: '#fff' }, light: { glow: '#000' } },
      speed: 2,
    });
  });

  it('lets a boolean replace a layer object', () => {
    expect(mergeOptions({ grid: { size: 10 } }, { grid: false }).grid).toBe(false);
  });
});

describe('toEngineConfig', () => {
  it('turns disabled layers into zero intensity', () => {
    const c = toEngineConfig(normalizeOptions({ aurora: false, meteors: false, cursor: false }));
    expect(c.aurora).toBe(0);
    expect(c.meteors).toBe(0);
    expect(c.spotlight).toBe(0);
    expect(c.field).toBe(0);
    expect(c.constellations).toBe(false);
  });

  it('clamps out-of-range numbers', () => {
    const c = toEngineConfig(
      normalizeOptions({ speed: -3, grain: 9, stars: { density: 99 }, quality: { fps: 0 } }),
    );
    expect(c.speed).toBe(0);
    expect(c.grain).toBe(0.3);
    expect(c.stars).toBe(4);
    expect(c.fps).toBe(1);
  });

  it('parses palette colors to 0..1 floats', () => {
    const c = toEngineConfig(normalizeOptions({ palette: { dark: { background: '#ff8000' } } }));
    expect(c.palettes.dark.background[0]).toBe(1);
    expect(c.palettes.dark.background[1]).toBeCloseTo(128 / 255);
    expect(c.palettes.dark.background[2]).toBe(0);
  });

  it('keeps the adaptive floor below the starting resolution', () => {
    const c = toEngineConfig(normalizeOptions({ quality: { scale: 0.3, minScale: 0.6 } }));
    expect(c.minScale).toBeLessThanOrEqual(c.scale);
  });
});
