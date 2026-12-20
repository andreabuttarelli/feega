vi.hoisted(() => {
  globalThis.WebSocket = class {
    close() {}
    send() {}
    addEventListener() {}
  } as never;
});

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AiPanel from './AiPanel.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const composer = () => {
  mounted = mount(AiPanel, { target: document.body, props: { context: null, tohost: vi.fn(), capture: async () => null } });
  flushSync();

  return document.querySelector('.composer') as HTMLElement;
};

const dragEvent = (type: string, data: Record<string, string>, files: File[] = []) => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const types = [...Object.keys(data), ...(files.length ? ['Files'] : [])];
  Object.defineProperty(event, 'dataTransfer', { value: { types, files, getData: (type: string) => data[type] ?? '' } });

  return event;
};

const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve, 20));
  flushSync();
};

describe('dragging files over the composer', () => {
  it('shows the drop overlay while a drag is over it, and hides it on drop', () => {
    const target = composer();

    target.dispatchEvent(dragEvent('dragenter', { 'text/uri-list': 'file:///work/a.ts' }));
    flushSync();

    expect(document.querySelector('[data-testid="ai-drop"]')?.textContent).toContain('Drop here');

    target.dispatchEvent(dragEvent('drop', { 'text/uri-list': 'file:///work/a.ts' }));
    flushSync();

    expect(document.querySelector('[data-testid="ai-drop"]')).toBeNull();
  });

  it('does not hint at Shift outside VS Code', () => {
    composer().dispatchEvent(dragEvent('dragenter', { Files: '' }, [new File(['x'], 'a.md')]));
    flushSync();

    expect(document.querySelector('[data-testid="ai-drop-hint"]')).toBeNull();
  });

  it('turns a dropped Explorer file into a chip with its name', () => {
    const target = composer();

    target.dispatchEvent(dragEvent('drop', { 'text/uri-list': 'file:///work/app/src/Button.svelte' }));
    flushSync();

    const chip = document.querySelector('[data-testid="ai-file-chip"]');
    expect(chip?.textContent).toContain('Button.svelte');
    expect(chip?.getAttribute('title')).toBe('/work/app/src/Button.svelte');
  });

  it('removes a chip with its cross', () => {
    const target = composer();
    target.dispatchEvent(dragEvent('drop', { 'text/uri-list': 'file:///work/a.ts' }));
    flushSync();

    (document.querySelector('[data-testid="ai-file-chip"] button') as HTMLButtonElement).click();
    flushSync();

    expect(document.querySelector('[data-testid="ai-file-chip"]')).toBeNull();
  });

  it('attaches a dropped document by content', async () => {
    const target = composer();

    target.dispatchEvent(dragEvent('drop', {}, [new File(['# hi'], 'brief.md', { type: 'text/markdown' })]));
    await settle();

    expect(document.querySelector('[data-testid="ai-file-chip"]')?.textContent).toContain('brief.md');
  });

  it('refuses a document over 20 MB and says why', async () => {
    const target = composer();
    const big = new File([new Uint8Array(21 * 1024 * 1024)], 'huge.pdf', { type: 'application/pdf' });

    target.dispatchEvent(dragEvent('drop', {}, [big]));
    await settle();

    expect(document.querySelector('[data-testid="ai-file-chip"]')).toBeNull();
    expect(document.querySelector('[data-testid="ai-image-notice"]')?.textContent).toContain('"huge.pdf" is 21.0 MB. PDFs can be up to 20 MB.');
  });

  it('refuses the eleventh attachment', () => {
    const target = composer();
    const paths = Array.from({ length: 11 }, (_, i) => `file:///work/f${i}.ts`).join('\r\n');

    target.dispatchEvent(dragEvent('drop', { 'text/uri-list': paths }));
    flushSync();

    expect(document.querySelectorAll('[data-testid="ai-file-chip"]')).toHaveLength(10);
    expect(document.querySelector('[data-testid="ai-image-notice"]')?.textContent).toContain('"f10.ts" left out: a message takes up to 10 attachments.');
  });

  it('takes pasted files by the same rules', async () => {
    composer();
    const input = document.querySelector('[data-testid="ai-input"]') as HTMLElement;
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: { files: [new File(['x'], 'notes.txt')] } });

    input.dispatchEvent(paste);
    await settle();

    expect(document.querySelector('[data-testid="ai-file-chip"]')?.textContent).toContain('notes.txt');
  });
});
