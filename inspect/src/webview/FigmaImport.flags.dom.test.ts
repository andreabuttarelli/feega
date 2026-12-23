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
  it('goes straight to Figma, with no source to pick', () => {
    const view = { step: FigmaStep.Connected, team: 'Acme', connectedBy: 'Ada', canManage: true };
    mounted = mount(FigmaImport, { target: document.body, props: { view, onsignin: none, onconnect: none, ondiff: none, onpaste: none, onfile: none, onpictures: none, onapply: none, onpick: none, onrecheck: none, onclose: none, onplace: none, onopen: none, onundo: none } });
    flushSync();

    expect(document.querySelector('[data-testid=import-source]')).toBeNull();
    expect(document.querySelector('[data-testid=figma-file]')).not.toBeNull();
  });
});
