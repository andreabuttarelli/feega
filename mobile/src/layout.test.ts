import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHAT_MIN_PX, Pointer, SHELL_TOKENS, ShellLayout } from '../../packages/desktop-ui/src/shell';
import { Column, LAYOUT, Nav, Size, layoutFor, sizeOf } from './layout';

const appJson = JSON.parse(readFileSync(resolve(__dirname, '../app.json'), 'utf8'));
const shellCss = readFileSync(resolve(__dirname, '../../inspect/src/webview/shell-tokens.css'), 'utf8');

const cssToken = (name: string): string => shellCss.match(new RegExp(`--${name}:\\s*([^;]+);`))![1].trim();

describe('sizeOf', () => {
  it.each([
    [390, 844, Pointer.Coarse, Size.Phone],
    [400, 1024, Pointer.Coarse, Size.Phone],
    [600, 900, Pointer.Coarse, Size.Phone],
    [844, 390, Pointer.Coarse, Size.Phone],
    [932, 430, Pointer.Coarse, Size.Phone],
    [601, 900, Pointer.Coarse, Size.Medium],
    [744, 1133, Pointer.Coarse, Size.Medium],
    [820, 1180, Pointer.Coarse, Size.Medium],
    [899, 1180, Pointer.Coarse, Size.Medium],
    [900, 1180, Pointer.Coarse, Size.Wide],
    [1180, 820, Pointer.Coarse, Size.Wide],
    [900, 420, Pointer.Fine, Size.Wide]
  ])('%ix%i (%s) is %s', (width, height, pointer, size) => {
    expect(sizeOf(width, height, pointer)).toBe(size);
  });
});

describe('LAYOUT', () => {
  it('uses desktop two-pane arrangement on every wide window above the phone breakpoint', () => {
    expect(LAYOUT[Size.Phone].twoPane).toBe(false);
    expect(LAYOUT[Size.Medium].twoPane).toBe(true);
    expect(LAYOUT[Size.Wide].twoPane).toBe(true);
  });

  it('keeps the bottom layout on phone and desktop chrome on tablet widths', () => {
    expect(LAYOUT[Size.Phone].nav).toBe(Nav.Bottom);
    expect(LAYOUT[Size.Medium].nav).toBe(Nav.Sidebar);
    expect(LAYOUT[Size.Wide].nav).toBe(Nav.Sidebar);
  });

  it('grows the project grid from one to three columns', () => {
    expect([Size.Phone, Size.Medium, Size.Wide].map((size) => LAYOUT[size].columns)).toEqual([1, 2, 3]);
  });
});

describe('layoutFor', () => {
  it('follows live window dimensions across Split View and rotation', () => {
    const narrow = layoutFor(400, 1024, Pointer.Coarse);
    const split = layoutFor(678, 1032, Pointer.Coarse);
    const portrait = layoutFor(820, 1180, Pointer.Coarse);
    const landscape = layoutFor(1180, 820, Pointer.Coarse);
    const sidewaysPhone = layoutFor(844, 390, Pointer.Coarse);

    expect(narrow.mode).toBe(ShellLayout.Phone);
    expect(sidewaysPhone.mode).toBe(ShellLayout.Phone);
    expect(split.mode).toBe(ShellLayout.Desktop);
    expect(portrait.mode).toBe(ShellLayout.Desktop);
    expect(landscape.mode).toBe(ShellLayout.Desktop);
    expect(split.chatWidth).toBe(CHAT_MIN_PX);
    expect(landscape.chatWidth).toBe(437);
  });

  it('keeps forms near 560 and lists near 720', () => {
    expect(Column.Form).toBe(560);
    expect(Column.List).toBe(720);
  });
});

describe('iPad multitasking config', () => {
  it('enables tablet support, all orientations, and non-fullscreen resizing', () => {
    expect(appJson.expo.orientation).toBe('default');
    expect(appJson.expo.ios.supportsTablet).toBe(true);
    expect(appJson.expo.ios.requireFullScreen).toBe(false);
    expect(appJson.expo.ios.infoPlist['UISupportedInterfaceOrientations~ipad']).toEqual([
      'UIInterfaceOrientationPortrait',
      'UIInterfaceOrientationPortraitUpsideDown',
      'UIInterfaceOrientationLandscapeLeft',
      'UIInterfaceOrientationLandscapeRight'
    ]);
  });
});

describe('shared desktop shell tokens', () => {
  it('match inspect/src/webview/shell-tokens.css', () => {
    expect(SHELL_TOKENS.bg).toBe(cssToken('sh-bg'));
    expect(SHELL_TOKENS.panel).toBe(cssToken('sh-panel'));
    expect(SHELL_TOKENS.stage).toBe(cssToken('sh-stage'));
    expect(SHELL_TOKENS.card).toBe(cssToken('sh-card'));
    expect(SHELL_TOKENS.hover).toBe(cssToken('sh-hover'));
    expect(SHELL_TOKENS.raised).toBe(cssToken('sh-raised'));
    expect(SHELL_TOKENS.warm).toBe(cssToken('sh-warm'));
    expect(SHELL_TOKENS.gap).toBe(parseInt(cssToken('sh-gap'), 10));
    expect(SHELL_TOKENS.paneRadius).toBe(parseInt(cssToken('sh-r-pane'), 10));
  });
});
