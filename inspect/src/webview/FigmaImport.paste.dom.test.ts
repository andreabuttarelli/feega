import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { FigmaStep, type FigmaView } from '../host/figma-view';
import FigmaImport from './FigmaImport.svelte';
import { ImportSource } from './import-sources';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const none = () => undefined;

function open(view: FigmaView | null, onpaste: (html: string) => void = none, onfile: (base64: string) => void = none, onpictures: (files: { name: string; base64: string }[]) => void = none) {
  mounted = mount(FigmaImport, { target: document.body, props: { view, start: ImportSource.Figma, onsignin: none, onconnect: none, ondiff: none, onpaste, onfile, onpictures, onapply: none, onpick: none, onrecheck: none, onclose: none, onplace: none, onopen: none, onundo: none } });
  flushSync();
}

const view = (step: FigmaStep): FigmaView => ({ step, team: 'Acme', connectedBy: 'Ada', canManage: true });

function pasted(html: string, text = '') {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { getData: (type: string) => (type === 'text/html' ? html : text) } });
  window.dispatchEvent(event);
  flushSync();

  return event;
}

const FIGMA_COPY = '<meta charset="utf-8"><span data-metadata="(figmeta)e30=(/figmeta)"></span><span data-buffer="(figma)ZmlnLWtpd2k=(/figma)"></span>';

describe.each([FigmaStep.SignedOut, FigmaStep.Disconnected, FigmaStep.Connected])('the import view at step %s', (step) => {
  it('keeps connecting as the main choice and offers the paste as one plain line after it', () => {
    open(view(step));

    const line = document.querySelector('[data-testid=figma-paste]')!;
    const main = document.querySelector('[data-testid=figma-signin], [data-testid=figma-connect], [data-testid=figma-file]')!;

    expect(main.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(line.tagName).toBe('P');
    expect(line.textContent).toMatch(/paste screens copied in figma, or drop a \.fig file/i);
    expect(document.body.textContent).not.toMatch(/no account|no limit/i);
  });
});

describe('the import view before the account answers', () => {
  it('still asks the account first', () => {
    open(null);

    expect(document.body.textContent).toMatch(/checking your feega account/i);
  });
});

describe('pasting into the import view', () => {
  it('hands a Figma copy to the host, and keeps the event from doing anything else', () => {
    const seen: string[] = [];
    open(view(FigmaStep.SignedOut), (html) => seen.push(html));

    const event = pasted(FIGMA_COPY);

    expect(seen).toEqual([FIGMA_COPY]);
    expect(event.defaultPrevented).toBe(true);
  });

  it('leaves any other paste alone', () => {
    const seen: string[] = [];
    open(view(FigmaStep.Connected), (html) => seen.push(html));

    pasted('<p>hello</p>', 'hello');

    expect(seen).toEqual([]);
  });

  it('does not take a paste once the result is on screen', () => {
    const seen: string[] = [];
    open({ ...view(FigmaStep.Diff), rows: [] }, (html) => seen.push(html));

    pasted(FIGMA_COPY);

    expect(seen).toEqual([]);
  });
});

describe('dropping a .fig file on the import view', () => {
  const drop = async (...files: File[]) => {
    const event = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { files } });
    (document.querySelector('[data-testid=figma-paste]') ?? document.body).dispatchEvent(event);
    await new Promise((resolve) => setTimeout(resolve, 20));

    return event;
  };

  it('hands the file to the host as base64', async () => {
    const seen: string[] = [];
    open(view(FigmaStep.Connected), none, (base64) => seen.push(base64));

    const event = await drop(new File([new Uint8Array([102, 105, 103])], 'design.fig'));

    expect(seen).toEqual([btoa('fig')]);
    expect(event.defaultPrevented).toBe(true);
  });

  it('ignores a file that is not a .fig', async () => {
    const seen: string[] = [];
    open(view(FigmaStep.Connected), none, (base64) => seen.push(base64));

    await drop(new File(['x'], 'photo.png'));

    expect(seen).toEqual([]);
  });

  it('hands dropped pictures to the host by name, also once the review is open', async () => {
    const seen: { name: string; base64: string }[][] = [];
    open({ ...view(FigmaStep.Diff), rows: [] }, none, none, (files) => seen.push(files));

    await drop(new File([new Uint8Array([1, 2, 3])], 'hero.png'), new File(['x'], 'notes.txt'));

    expect(seen).toEqual([[{ name: 'hero.png', base64: btoa('\u0001\u0002\u0003') }]]);
  });
});
