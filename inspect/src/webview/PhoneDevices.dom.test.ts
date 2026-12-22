import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PhoneDevices from './PhoneDevices.svelte';

let mounted: ReturnType<typeof mount> | null = null;
const calls: { url: string; init?: RequestInit }[] = [];
let devices = [{ id: 'd1', name: 'Ada iPhone', lastUsedAt: null as number | null }];

beforeEach(() => {
  calls.length = 0;
  devices = [{ id: 'd1', name: 'Ada iPhone', lastUsedAt: null }];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      url.endsWith('/remove') && (devices = []);

      return { json: async () => ({ devices }) };
    })
  );
});

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
};

describe('PhoneDevices', () => {
  it('lists the paired phones with their last use', async () => {
    mounted = mount(PhoneDevices, { target: document.body });
    await settle();

    expect(document.querySelector('[data-testid=phone-devices]')?.textContent).toContain('Ada iPhone · last used never');
  });

  it('removes a phone through the pairing route', async () => {
    mounted = mount(PhoneDevices, { target: document.body });
    await settle();
    (document.querySelector('[data-testid=phone-remove]') as HTMLButtonElement).click();
    await settle();

    expect(calls.at(-1)?.url).toBe('/phone-pairing/remove');
    expect(JSON.parse(String(calls.at(-1)?.init?.body))).toEqual({ id: 'd1' });
    expect(document.querySelector('[data-testid=phone-devices]')).toBeNull();
  });

  it('shows nothing when no phone is paired', async () => {
    devices = [];
    mounted = mount(PhoneDevices, { target: document.body });
    await settle();

    expect(document.querySelector('[data-testid=phone-devices]')).toBeNull();
  });
});
