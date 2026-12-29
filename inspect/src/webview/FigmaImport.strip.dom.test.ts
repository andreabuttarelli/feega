import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { DiffAction, Kind, type DiffRow } from '@feega/live-edit/import-kinds';
import { FigmaStep } from '../host/figma-view';
import FigmaImport from './FigmaImport.svelte';
import { ImportSource } from './import-sources';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const none = () => undefined;

const row = (name: string, kind: Kind, figma: string): DiffRow => ({ name, kind, figma, code: null, action: DiffAction.Add });

function open(rows: DiffRow[]) {
  const view = {
    step: FigmaStep.Diff,
    team: 'Acme',
    connectedBy: 'Ada',
    canManage: true,
    rows,
    components: { rows: [], screens: [], targets: [], images: { saved: 0, folder: '', failed: [] } }
  };
  mounted = mount(FigmaImport, { target: document.body, props: { start: ImportSource.Figma, view, onsignin: none, onconnect: none, ondiff: none, onpaste: none, onfile: none, onpictures: none, onapply: none, onpick: none, onrecheck: none, onclose: none, onplace: none, onopen: none, onundo: none } });
  flushSync();
}

describe('the tokens strip of an import', () => {
  it('shows one swatch for two tokens with the same colour', () => {
    open([row('Black', Kind.Color, '#000000'), row('Black / 100', Kind.Color, '#000000'), row('Paper', Kind.Color, '#ffffff')]);

    expect(document.querySelectorAll('.strip .swatch')).toHaveLength(2);
  });

  it('shows one corner for two tokens with the same radius', () => {
    open([row('radius/card', Kind.Radius, '8px'), row('radius/button', Kind.Radius, '8px')]);

    expect(document.querySelectorAll('.strip .corner')).toHaveLength(1);
  });
});
