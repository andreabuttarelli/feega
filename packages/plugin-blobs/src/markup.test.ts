import { describe, expect, it } from 'vitest';
import { Animation, DEFAULT_BLOB, GradientKind, dataOf, pathOf, type Blob } from './blob';
import { Syntax, innerOf, sheetOf, svgOf, syntaxOf } from './markup';

const make = (changes: Partial<Blob> = {}): Blob => ({ ...DEFAULT_BLOB, ...changes });

describe('the syntax follows the file', () => {
  it('is JSX only for React files', () => {
    expect(syntaxOf('src/App.tsx')).toBe(Syntax.Jsx);
    expect(syntaxOf('src/App.jsx')).toBe(Syntax.Jsx);
    expect(syntaxOf('src/App.svelte')).toBe(Syntax.Html);
    expect(syntaxOf('src/App.vue')).toBe(Syntax.Html);
    expect(syntaxOf('src/page.astro')).toBe(Syntax.Html);
    expect(syntaxOf('index.html')).toBe(Syntax.Html);
  });
});

describe('the svg element', () => {
  it('carries its parameters as data attributes and is a plain inline svg', () => {
    const svg = svgOf(make(), Syntax.Html);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).toContain('viewBox="0 0 200 200"');
    expect(svg).toContain('aria-hidden="true"');
    for (const [name, value] of Object.entries(dataOf(make()))) {
      expect(svg).toContain(`${name}="${value}"`);
    }
  });

  it('holds one path filled by its own gradient', () => {
    const inner = innerOf(make(), Syntax.Html);
    expect(inner.match(/<path /g)).toHaveLength(1);
    expect(inner).toContain(`d="${pathOf(make())}"`);
    const id = inner.match(/<linearGradient id="([^"]+)"/)![1];
    expect(inner).toContain(`fill="url(#${id})"`);
  });

  it('gives each seed its own gradient id, so two blobs never share one', () => {
    const id = (seed: number) => innerOf(make({ seed }), Syntax.Html).match(/Gradient id="([^"]+)"/)![1];
    expect(id(1)).not.toBe(id(2));
  });

  it('keeps clicks on the svg itself, so the whole blob is one selectable element', () => {
    expect(innerOf(make(), Syntax.Html)).toContain('<path pointer-events="none"');
  });
});

describe('the gradient', () => {
  it('is linear at an angle, with each colour as a stop', () => {
    const inner = innerOf(make({ angle: 90, colors: ['#111111', '#222222', '#333333'] }), Syntax.Html);
    expect(inner).toContain('gradientTransform="rotate(90 .5 .5)"');
    expect(inner.match(/<stop /g)).toHaveLength(3);
    expect(inner).toContain('<stop offset="0" stop-color="#111111"/>');
    expect(inner).toContain('<stop offset=".5" stop-color="#222222"/>');
    expect(inner).toContain('<stop offset="1" stop-color="#333333"/>');
  });

  it('is radial when asked', () => {
    const inner = innerOf(make({ gradient: GradientKind.Radial, angle: 45 }), Syntax.Html);
    expect(inner).toContain('<radialGradient');
    expect(inner).not.toContain('<linearGradient');
    expect(inner).toContain('rotate(45 .5 .5)');
  });

  it('puts two stops at both ends', () => {
    const inner = innerOf(make(), Syntax.Html);
    expect(inner).toContain('<stop offset="0"');
    expect(inner).toContain('<stop offset="1"');
    expect(inner.match(/<stop /g)).toHaveLength(2);
  });
});

describe('JSX', () => {
  it('uses camel case for svg attributes and an object for style', () => {
    const inner = innerOf(make({ animation: Animation.Drift, blur: 6 }), Syntax.Jsx);
    expect(inner).toContain('stopColor=');
    expect(inner).not.toContain('stop-color');
    expect(inner).toContain('pointerEvents="none"');
    expect(inner).not.toContain('pointer-events');
    expect(inner).toMatch(/style=\{\{ transformOrigin: '100px 100px', animation: 'feega-blob-drift [\d.]+s ease-in-out infinite alternate' \}\}/);
  });

  it('keeps the data attributes and the svg tag the same', () => {
    expect(svgOf(make(), Syntax.Jsx)).toContain('data-seed="20260"');
    expect(svgOf(make(), Syntax.Jsx)).toContain('aria-hidden="true"');
  });
});

describe('animation', () => {
  it('none draws a still path', () => {
    const inner = innerOf(make(), Syntax.Html);
    expect(inner).not.toContain('<animate');
    expect(inner).not.toContain('<g ');
  });

  it('morph moves the path between seeded shapes with SMIL and loops back to the first', () => {
    const blob = make({ animation: Animation.Morph, speed: 5 });
    const inner = innerOf(blob, Syntax.Html);
    expect(inner).toContain('<animate attributeName="d"');
    expect(inner).toContain('repeatCount="indefinite"');
    expect(inner).toContain('dur="8s"');
    expect(inner).toContain(`values="${[0, 1, 2, 0].map((shape) => pathOf(blob, shape)).join(';')}"`);
    expect(inner).toContain('calcMode="spline"');
  });

  it('morph keeps a still copy of the path for people who prefer reduced motion', () => {
    const inner = innerOf(make({ animation: Animation.Morph }), Syntax.Html);
    expect(inner).toContain('data-role="live"');
    expect(inner).toMatch(/<path data-role="still" display="none"/);
  });

  it('drift moves the shape with a CSS animation on a group inside the svg', () => {
    const inner = innerOf(make({ animation: Animation.Drift, speed: 10 }), Syntax.Html);
    expect(inner).toContain('<g data-role="drift" style="transform-origin: 100px 100px; animation: feega-blob-drift 3s ease-in-out infinite alternate">');
    expect(inner).not.toContain('<animate');
  });

  it('a faster speed is a shorter cycle', () => {
    const slow = innerOf(make({ animation: Animation.Morph, speed: 1 }), Syntax.Html);
    const fast = innerOf(make({ animation: Animation.Morph, speed: 10 }), Syntax.Html);
    expect(slow).toContain('dur="40s"');
    expect(fast).toContain('dur="4s"');
  });
});

describe('blur', () => {
  it('is absent by default', () => {
    expect(innerOf(make(), Syntax.Html)).not.toContain('feGaussianBlur');
  });

  it('is a Gaussian blur filter on the path when set', () => {
    const inner = innerOf(make({ blur: 8 }), Syntax.Html);
    const id = inner.match(/<filter id="([^"]+)"/)![1];
    expect(inner).toContain('<feGaussianBlur stdDeviation="8"/>');
    expect(inner).toContain(`filter="url(#${id})"`);
  });
});

describe('the stylesheet rules', () => {
  it('are not needed without animation', () => {
    expect(sheetOf(make())).toBeUndefined();
  });

  it('hold the drift keyframes and the reduced motion rule when animated', () => {
    for (const animation of [Animation.Morph, Animation.Drift]) {
      const sheet = sheetOf(make({ animation }))!;
      expect(sheet.css).toContain(sheet.marker);
      expect(sheet.css).toContain('@keyframes feega-blob-drift');
      expect(sheet.css).toContain('@media (prefers-reduced-motion: reduce)');
      expect(sheet.css).toContain('[data-blob] [data-role=live] { display: none; }');
      expect(sheet.css).toContain('[data-blob] [data-role=still] { display: inline; }');
      expect(sheet.css).toContain('[data-blob] [data-role=drift] { animation: none !important; }');
    }
  });
});
