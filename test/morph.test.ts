import { describe, expect, it } from 'vitest';
import { blendConfig } from '../src/engine/engine';
import { normalizeOptions, toEngineConfig } from '../src/options';

const config = (preset: 'cosmos' | 'mango' | 'sunset') => toEngineConfig(normalizeOptions({ preset }));

describe('blendConfig', () => {
  it('starts where it was and ends where it goes', () => {
    const a = config('cosmos');
    const b = config('mango');
    expect(blendConfig(a, b, 0).sun).toEqual(a.sun);
    expect(blendConfig(a, b, 1).sun).toEqual(b.sun);
    expect(blendConfig(a, b, 1).palettes.dark.background).toEqual(b.palettes.dark.background);
  });

  it('fades layers in and out, and glides what moves', () => {
    const a = config('cosmos');
    const b = config('mango');
    const half = blendConfig(a, b, 0.5);
    expect(half.mesh[0]).toBeCloseTo((a.mesh[0] + b.mesh[0]) / 2);
    expect(half.clouds[0]).toBeCloseTo(b.clouds[0] / 2);
    expect(half.nebula).toBeCloseTo((a.nebula + b.nebula) / 2);
    expect(half.meshPoints[0]).toBeCloseTo((a.meshPoints[0] + b.meshPoints[0]) / 2);
    expect(half.palettes.light.background[0]).toBeCloseTo((a.palettes.light.background[0] + b.palettes.light.background[0]) / 2);
  });

  it('applies at once what is not part of the look', () => {
    const a = { ...config('cosmos'), scale: 0.5, click: 'shockwave' as const };
    const b = { ...config('sunset'), scale: 1, click: 'none' as const };
    const early = blendConfig(a, b, 0.1);
    expect(early.scale).toBe(1);
    expect(early.click).toBe('none');
    expect(early.models).toBe(b.models);
  });
});
