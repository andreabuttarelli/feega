import { describe, expect, it } from 'vitest';
import { Kind } from '@feega/live-edit/design-kind';
import type { DesignItem } from '../messages';
import { Layout, layoutOf, sampleStyleOf } from './design-look';

const item = (kind: Kind, parts?: Record<string, string>): DesignItem => ({ id: 'x', kind, value: 'v', parts, count: 0, uses: [] });

describe('design look', () => {
  it('lays swatch kinds out as cards and type kinds as rows', () => {
    expect([Kind.Colour, Kind.Radius, Kind.Shadow, Kind.Spacing].map(layoutOf)).toEqual(Array(4).fill(Layout.Cards));
    expect([Kind.Font, Kind.TextStyle, Kind.Size, Kind.Other].map(layoutOf)).toEqual(Array(4).fill(Layout.Rows));
  });

  it('styles a sample from the value or the text style parts', () => {
    expect(sampleStyleOf(item(Kind.Colour), '#ff6a1a', 72)).toContain('background:#ff6a1a');
    expect(sampleStyleOf(item(Kind.TextStyle, { size: '48px', weight: '600' }), '', 72)).toBe('font-size:clamp(12px,48px,32px);font-weight:600');
  });

  it.each(['#ffffff', '#ff5100', '#000', '#00000000', 'rgb(255 81 0 / 0.08)', '#ffffff1a', '#f0eee98c', 'rgb(255 255 255 / 0.1)'])('paints the swatch for %s with a height of its own', (value) => {
    const style = sampleStyleOf(item(Kind.Colour), value, 72);

    expect(style).toContain('height:72px');
    expect(style).toContain('width:100%');
    expect(style).not.toContain('%;height:100%');
  });

  it.each(['#ffffff1a', '#f0eee98c', '#fff8', '#00000000', 'rgb(255 81 0 / 0.08)', 'rgb(255 255 255 / 0.1)'])('puts a checkerboard under the translucent %s', (value) => {
    expect(sampleStyleOf(item(Kind.Colour), value, 72)).toContain('conic-gradient');
  });

  it.each(['#ffffff', '#ff5100', '#fff', '#ffffffff', 'rgb(0 77 255)'])('leaves the opaque %s on a plain fill', (value) => {
    expect(sampleStyleOf(item(Kind.Colour), value, 72)).not.toContain('conic-gradient');
  });

  it('paints an unresolved reference as an empty checker swatch with a dashed border', () => {
    const style = sampleStyleOf(item(Kind.Colour), 'var(--missing)', 72);

    expect(style).toContain('conic-gradient');
    expect(style).toContain('border:1px dashed');
    expect(style).toContain('height:72px');
  });

  it.each([Kind.Colour, Kind.Shadow, Kind.Font, Kind.Size])('a %s from the project cannot add a second declaration', (kind) => {
    const style = sampleStyleOf({ kind } as DesignItem, 'red;position:fixed', 40);

    expect(style).not.toContain('position');
  });
});
