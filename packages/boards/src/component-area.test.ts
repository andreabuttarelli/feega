import { describe, expect, it } from 'vitest';
import { blankComponent, parseComponent, serializeComponent, withArea } from './component';

const button = blankComponent('src/components/Button.tsx', 'Button');

describe('area of a component item', () => {
  it('has no area until a side is fixed, so it hugs its content', () => {
    expect(button.area).toBeUndefined();
    expect(serializeComponent(button)).not.toContain('area');
  });

  it('survives a round trip with one side fixed', () => {
    const spec = withArea(button, { w: 640 });

    expect(parseComponent(serializeComponent(spec))?.area).toEqual({ w: 640 });
  });

  it('keeps both sides when both are fixed', () => {
    expect(parseComponent(serializeComponent(withArea(button, { w: 1280, h: 800 })))?.area).toEqual({ w: 1280, h: 800 });
  });

  it('goes back to hugging a side when it is set to null, and drops the area when no side is left', () => {
    const both = withArea(button, { w: 1280, h: 800 });

    expect(withArea(both, { w: null }).area).toEqual({ h: 800 });
    expect(withArea(withArea(both, { w: null }), { h: null }).area).toBeUndefined();
  });

  it('refuses a side that is not a number of at least 24 pixels', () => {
    expect(parseComponent('{"file":"a.tsx","export":"B","area":{"w":-4,"h":10},"variants":[{"name":"A","props":{}}]}')?.area).toBeUndefined();
  });
});
