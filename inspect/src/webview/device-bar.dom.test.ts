import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DeviceBar from './DeviceBar.svelte';
import { Size } from './sizes';

const FIT = { width: 1280, height: 800, scale: 1 };

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const shown = (size: Size, onsize = vi.fn()) => {
  mounted = mount(DeviceBar, { target: document.body, props: { size, fit: FIT, onsize, onwidth: vi.fn() } });
  flushSync();

  return onsize;
};

const trigger = () => document.querySelector('[data-testid="device-button"]') as HTMLButtonElement;
const rows = () => [...document.querySelectorAll('[role="menuitem"]')] as HTMLElement[];
const open = async () => {
  trigger().dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }));
  await vi.waitFor(() => expect(rows().length).toBeGreaterThan(0));
};

describe('device dropdown in the top bar', () => {
  it('is one button instead of a row of icons', () => {
    shown(Size.Desktop);

    expect(document.querySelectorAll('.devices button')).toHaveLength(1);
    expect(document.querySelector('[role="radiogroup"]')).toBeNull();
  });

  it('names the active device', () => {
    shown(Size.Tablet);

    expect(trigger().getAttribute('aria-label')).toBe('Device: Tablet');
  });

  it('lists every size in the menu', async () => {
    shown(Size.Desktop);
    await open();

    const labels = rows().map((row) => row.textContent ?? '');

    expect(labels.some((label) => label.includes('Tablet'))).toBe(true);
    expect(labels.some((label) => label.includes('iPhone 15'))).toBe(true);
    expect(document.querySelector('[aria-label="Width"]')).not.toBeNull();
  });

  it('picks a size from the menu', async () => {
    const onsize = shown(Size.Desktop);
    await open();

    rows().find((row) => row.textContent?.includes('Tablet'))!.click();

    expect(onsize).toHaveBeenCalledWith(Size.Tablet);
  });

  it('keeps rotate for rotatable devices', () => {
    shown(Size.Iphone15);

    expect(document.querySelector('[aria-label="Rotate"]')).not.toBeNull();
  });
});
