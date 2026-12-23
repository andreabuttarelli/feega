import { describe, expect, it } from 'vitest';
import type { FigmaFile, FigmaNode } from './figma-file';
import { WidthClass, screenName, screensOf } from './screens';

const sized = (id: string, name: string, width: number, height: number, type = 'FRAME'): FigmaNode => ({ id, name, type, absoluteBoundingBox: { x: 0, y: 0, width, height }, children: [] });

const fileOf = (...children: FigmaNode[]): FigmaFile => ({ document: { id: '0:0', name: 'Document', type: 'DOCUMENT', children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children }] } });

describe('screens of a Figma file', () => {
  it('groups the sizes of one screen by name', () => {
    const screens = screensOf(fileOf(sized('1:1', 'Home / Desktop', 1440, 900), sized('1:2', 'Home - Phone', 390, 844), sized('1:3', 'Pricing', 1280, 800)));

    expect(screens.map((screen) => [screen.name, screen.frames.map((frame) => frame.widthClass)])).toEqual([
      ['Home', [WidthClass.Desktop, WidthClass.Phone]],
      ['Pricing', [WidthClass.Desktop]]
    ]);
  });

  it('classes widths into desktop, tablet and phone', () => {
    const [screen] = screensOf(fileOf(sized('1:1', 'Home 1440', 1440, 900), sized('1:2', 'Home 768', 768, 1024), sized('1:3', 'Home 390', 390, 844)));

    expect(screen!.frames.map((frame) => frame.widthClass)).toEqual([WidthClass.Desktop, WidthClass.Tablet, WidthClass.Phone]);
  });

  it('skips components, small frames and frames inside frames', () => {
    const inner = { ...sized('2:1', 'Card', 400, 600), children: [sized('2:2', 'Nested', 400, 600)] };
    const screens = screensOf(fileOf(sized('1:1', 'Button', 400, 600, 'COMPONENT_SET'), sized('1:2', 'Badge', 80, 24), inner));

    expect(screens.map((screen) => screen.name)).toEqual(['Card']);
  });

  it('opens sections', () => {
    const section = { ...sized('3:1', 'Flow', 3000, 2000, 'SECTION'), children: [sized('3:2', 'Sign in', 1440, 900)] };

    expect(screensOf(fileOf(section)).map((screen) => screen.name)).toEqual(['Sign in']);
  });

  it('keeps one frame per size and says so', () => {
    const [screen] = screensOf(fileOf(sized('1:1', 'Home', 1440, 900), sized('1:2', 'Home (Desktop)', 1440, 900)));

    expect(screen!.frames).toHaveLength(1);
    expect(screen!.warnings[0]).toContain('two desktop frames');
  });
});

describe('the name of a screen', () => {
  it.each([['iPhone 17', 'iPhone 17'], ['iPhone 16 Pro - 1', 'iPhone 16 Pro - 1'], ['Home / Desktop', 'Home'], ['Pricing (Phone)', 'Pricing']])('%s is named %s', (frame, name) => {
    expect(screenName(frame)).toBe(name);
  });
});
