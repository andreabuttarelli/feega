import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { FigmaStep } from '../host/figma-view';
import FigmaImport from './FigmaImport.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const none = () => undefined;

describe('Import from Figma with the Penpot flag off', () => {
  it('offers Figma and Pencil', () => {
    const view = { step: FigmaStep.Connected, team: 'Acme', connectedBy: 'Ada', canManage: true };
    mounted = mount(FigmaImport, { target: document.body, props: { view, onsignin: none, onconnect: none, ondiff: none, onpaste: none, onfile: none, onpictures: none, onapply: none, onpick: none, onrecheck: none, onclose: none, onplace: none, onopen: none, onundo: none } });
    flushSync();

    expect(document.querySelector('[data-testid=import-source-figma]')).not.toBeNull();
    expect(document.querySelector('[data-testid=import-source-pencil]')).not.toBeNull();
    expect(document.querySelector('[data-testid=import-source-penpot]')).toBeNull();
  });

  it('says Feega is not affiliated, and draws no Figma or Penpot mark', () => {
    const view = { step: FigmaStep.Connected, team: 'Acme', connectedBy: 'Ada', canManage: true };
    mounted = mount(FigmaImport, { target: document.body, props: { view, withPenpot: true, onsignin: none, onconnect: none, ondiff: none, onpaste: none, onfile: none, onpictures: none, onapply: none, onpick: none, onrecheck: none, onclose: none } as never });
    flushSync();

    expect(document.querySelector('[data-testid=import-affiliation]')?.textContent).toBe('Feega is not affiliated with Figma, Penpot or Pencil.');
    expect(document.querySelectorAll('[data-testid^=import-source-] svg')).toHaveLength(0);
  });
});
