import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { Verdict } from '@feega/site-text/match';
import { mountOverlay, type OverlayField } from './overlay';

function setup(body: string) {
  const dom = new JSDOM(`<!doctype html><body>${body}</body>`, { pretendToBeVisual: true });
  const picked: string[] = [];
  const edited: { id: string; text: string }[] = [];
  const overlay = mountOverlay(dom.window.document, { pick: (id) => picked.push(id), edit: (id, text) => edited.push({ id, text }) });

  return { dom, doc: dom.window.document, overlay, picked, edited };
}

const field = (id: string, text: string, verdict = Verdict.Editable, inline = true): OverlayField => ({ id, text, verdict, note: '', inline });

describe('overlay', () => {
  it('marks matched texts and reports the field of a click', () => {
    const { doc, overlay, picked } = setup('<h1>Build faster</h1><p>Welcome</p>');
    overlay.load([field('f0', 'Build faster'), field('f1', 'Welcome', Verdict.Shared)]);

    expect(doc.querySelector('h1')!.getAttribute('data-feega')).toBe('editable');
    expect(doc.querySelector('p')!.getAttribute('data-feega')).toBe('shared');

    doc.querySelector('h1')!.dispatchEvent(new doc.defaultView!.MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(picked).toEqual(['f0']);
  });

  it('tells apart the same text in two places by order', () => {
    const { doc, overlay, picked } = setup('<p id="a">Hi</p><p id="b">Hi</p>');
    overlay.load([field('f0', 'Hi', Verdict.Shared), field('f1', 'Hi', Verdict.Shared)]);

    doc.getElementById('b')!.dispatchEvent(new doc.defaultView!.MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(picked).toEqual(['f1']);
  });

  it('shows a draft live and survives the page re-rendering the text', async () => {
    const { doc, overlay } = setup('<h1>Build faster</h1>');
    overlay.load([field('f0', 'Build faster')]);

    overlay.draft('f0', 'Ship faster');
    expect(doc.querySelector('h1')!.textContent).toBe('Ship faster');

    doc.querySelector('h1')!.textContent = 'Build faster';
    await new Promise((resolve) => setTimeout(resolve));
    expect(doc.querySelector('h1')!.textContent).toBe('Ship faster');
  });

  it('puts a draft back when asked to reset it', () => {
    const { doc, overlay } = setup('<h1>Build faster</h1>');
    overlay.load([field('f0', 'Build faster')]);
    overlay.draft('f0', 'Ship faster');

    overlay.reset('f0');

    expect(doc.querySelector('h1')!.textContent).toBe('Build faster');
  });

  it('keeps a sent text as the new baseline so it can be reset again', () => {
    const { doc, overlay } = setup('<h1>Build faster</h1>');
    overlay.load([field('f0', 'Build faster')]);
    overlay.draft('f0', 'Ship faster');

    overlay.rebase('f0', 'Ship faster');
    overlay.draft('f0', 'Build faster');

    expect(doc.querySelector('h1')!.textContent).toBe('Build faster');
  });

  it('marks the focused field and scrolls to it', () => {
    const { doc, overlay } = setup('<h1>A</h1><p>B</p>');
    const scroll = vi.fn();
    (doc.querySelector('p') as HTMLElement).scrollIntoView = scroll;
    overlay.load([field('f0', 'A'), field('f1', 'B')]);

    overlay.focus('f1');

    expect(doc.querySelector('p')!.hasAttribute('data-feega-active')).toBe(true);
    expect(doc.querySelector('h1')!.hasAttribute('data-feega-active')).toBe(false);
    expect(scroll).toHaveBeenCalled();
  });

  it('wraps a text that shares its parent with other text', () => {
    const { doc, overlay } = setup('<p>Welcome <b>friend</b></p>');
    overlay.load([field('f0', 'Welcome')]);

    overlay.draft('f0', 'Hello');

    expect(doc.querySelector('p')!.textContent).toBe('Hello friend');
    expect(doc.querySelector('b')!.textContent).toBe('friend');
  });

  describe('inline editing', () => {
    const open = (body = '<h1>Build faster</h1>', fields = [field('f0', 'Build faster')]) => {
      const set = setup(body);
      set.overlay.load(fields);
      const el = set.doc.querySelector('h1,p') as HTMLElement;
      const win = set.dom.window;
      const fire = (type: string, init: object = {}) => el.dispatchEvent(new win.Event(type, { bubbles: true, cancelable: true, ...init }));
      const key = (name: string) => el.dispatchEvent(new win.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
      const type = (text: string) => (el.textContent = text);

      return { ...set, el, fire, key, type };
    };

    it('turns an editable text into an editor on double click', () => {
      const { el, fire } = open();

      fire('dblclick');

      expect(el.getAttribute('contenteditable')).toBeTruthy();
    });

    it('commits the typed text on Enter and stops editing', () => {
      const { el, fire, key, type, edited } = open();
      fire('dblclick');
      type('Ship faster');

      key('Enter');

      expect(edited).toEqual([{ id: 'f0', text: 'Ship faster' }]);
      expect(el.hasAttribute('contenteditable')).toBe(false);
    });

    it('commits on blur', () => {
      const { fire, type, edited } = open();
      fire('dblclick');
      type('Ship faster');

      fire('blur');

      expect(edited).toEqual([{ id: 'f0', text: 'Ship faster' }]);
    });

    it('cancels on Escape and puts the text back', () => {
      const { el, fire, key, type, edited } = open();
      fire('dblclick');
      type('Ship faster');

      key('Escape');

      expect(edited).toEqual([]);
      expect(el.textContent).toBe('Build faster');
      expect(el.hasAttribute('contenteditable')).toBe(false);
    });

    it('does not commit twice when Enter is followed by the blur', () => {
      const { fire, key, type, edited } = open();
      fire('dblclick');
      type('Ship faster');

      key('Enter');
      fire('blur');

      expect(edited).toHaveLength(1);
    });

    it('commits nothing when the text did not change', () => {
      const { fire, key, edited } = open();
      fire('dblclick');

      key('Enter');

      expect(edited).toEqual([]);
    });

    it('keeps what is typed when the page re-renders around a draft', async () => {
      const { doc, overlay, el, fire, type } = open();
      overlay.draft('f0', 'Ship faster');
      fire('dblclick');
      type('Ship fa');

      await new Promise((resolve) => setTimeout(resolve));

      expect(doc.querySelector('h1')!.textContent).toBe('Ship fa');
      expect(el.hasAttribute('contenteditable')).toBe(true);
    });

    it('does not open a developer-only text', () => {
      const { el, fire } = open('<h1>Build faster</h1>', [field('f0', 'Build faster', Verdict.Locked, false)]);

      fire('dblclick');

      expect(el.hasAttribute('contenteditable')).toBe(false);
    });

    it('does not open a text that is only a rendered template', () => {
      const { el, fire } = open('<h1>Hello Anna</h1>', [field('f0', 'Hello Anna', Verdict.Editable, false)]);

      fire('dblclick');

      expect(el.hasAttribute('contenteditable')).toBe(false);
    });

    it('picks the field once for a double click, so the form does not take the focus back', () => {
      const { el, picked, dom } = open();
      const click = (detail: number) => el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, detail }));

      click(1);
      click(2);

      expect(picked).toEqual(['f0']);
    });

    it('waits for the form to take focus before opening, so the form cannot take it back', () => {
      const { el, fire, overlay, dom } = open();
      el.scrollIntoView = () => undefined;
      el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));

      fire('dblclick');
      expect(el.hasAttribute('contenteditable')).toBe(false);

      overlay.focus('f0');
      expect(el.hasAttribute('contenteditable')).toBe(true);
    });

    it('does not pick the field again while editing', () => {
      const { el, fire, picked, dom } = open();
      fire('dblclick');
      picked.length = 0;

      el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true }));

      expect(picked).toEqual([]);
    });
  });

  describe('developer-only hint', () => {
    it('says the text is set by the developer while hovering it, and only then', () => {
      const { doc, dom, overlay } = setup('<h1>Build faster</h1>');
      overlay.load([field('f0', 'Build faster', Verdict.Locked, false)]);
      const h1 = doc.querySelector('h1')!;

      h1.dispatchEvent(new dom.window.MouseEvent('mouseover', { bubbles: true }));
      expect(doc.querySelector('[data-feega-hint]')?.textContent).toBe('Set by the developer');

      h1.dispatchEvent(new dom.window.MouseEvent('mouseout', { bubbles: true }));
      expect(doc.querySelector('[data-feega-hint]')).toBeNull();
    });

    it('shows no hint on an editable text', () => {
      const { doc, dom, overlay } = setup('<h1>Build faster</h1>');
      overlay.load([field('f0', 'Build faster')]);

      doc.querySelector('h1')!.dispatchEvent(new dom.window.MouseEvent('mouseover', { bubbles: true }));

      expect(doc.querySelector('[data-feega-hint]')).toBeNull();
    });
  });
});
