import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { PenpotStep } from '../host/penpot/penpot-view';
import PenpotImport from './PenpotImport.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const none = () => undefined;

describe('the boards of a Penpot file', () => {
  it('list a board that sits on two pages under the same id', () => {
    const boards = [
      { id: 'same', name: 'Components', page: 'Components' },
      { id: 'same', name: 'Components', page: 'Main components' }
    ];
    const view = { step: PenpotStep.Choose, instance: 'http://localhost:9001', boards };

    expect(() => {
      mounted = mount(PenpotImport, { target: document.body, props: { view, onkey: none, onread: none, ontokens: none, onboard: none, onapply: none, onopen: none, onclose: none } });
      flushSync();
    }).not.toThrow();
    expect(document.querySelectorAll('option')).toHaveLength(2);
  });
});
