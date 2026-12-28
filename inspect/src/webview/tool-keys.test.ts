import { describe, expect, it } from 'vitest';
import { Mode } from '../messages';
import { toolKeyOf } from './modes';
import { Size, SizeSink, sizeKeyOf } from './sizes';
import { HostShell, shortcutRows } from './logo-menu';

describe('the keys the shortcut list names', () => {
  it('Shift+I does not pick the interact tool', () => {
    expect(toolKeyOf({ key: 'I', shiftKey: true })).toBeNull();
    expect(toolKeyOf({ key: 'i', shiftKey: false })).toBe(Mode.Interact);
  });

  it('1 to 4 reach whatever shows the page', () => {
    expect(sizeKeyOf('4', { canvas: true, single: false })).toEqual({ sink: SizeSink.Canvas, size: Size.Phone });
    expect(sizeKeyOf('4', { canvas: true, single: true })).toEqual({ sink: SizeSink.Single, size: Size.Phone });
    expect(sizeKeyOf('4', { canvas: false, single: false })).toEqual({ sink: SizeSink.Editor, size: Size.Phone });
    expect(sizeKeyOf('5', { canvas: true, single: false })).toBeNull();
  });

  it('a browser is not promised keys it keeps or ignores', () => {
    const keys = shortcutRows(HostShell.Browser).map((row) => row.keys);
    expect(keys.filter((one) => ['⇧⌘O', '⌘,', '⌘W', '⇧⌘T', '⌘\\'].includes(one))).toEqual([]);
    expect(shortcutRows(HostShell.Desktop).map((row) => row.keys)).toContain('⌘,');
  });
});
