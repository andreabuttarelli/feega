import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { Matched, describeStep, matchStep, nameOf, roleOf } from './step-match.js';

function page(html: string) {
  return new JSDOM(`<body>${html}</body>`, { url: 'http://localhost:5173/' }).window.document;
}

describe('roleOf and nameOf', () => {
  it('reads an explicit role before the tag', () => {
    const doc = page('<div role="menuitem" id="a">New event</div><a href="/x" id="b">Go</a><button id="c" aria-label="Close">x</button>');

    expect(roleOf(doc.getElementById('a')!)).toBe('menuitem');
    expect(roleOf(doc.getElementById('b')!)).toBe('link');
    expect(nameOf(doc.getElementById('c')!)).toBe('Close');
  });

  it('names a button by its text, squeezing spaces', () => {
    const doc = page('<button id="a">  Add\n  event </button>');

    expect(nameOf(doc.getElementById('a')!)).toBe('Add event');
  });

  it('names a field by its label', () => {
    const doc = page('<label for="e">Email</label><input id="e" type="email">');

    expect(nameOf(doc.getElementById('e')!)).toBe('Email');
  });
});

describe('matchStep', () => {
  it('prefers the source tag', () => {
    const doc = page('<button data-feega-src="a.svelte:4:2" id="a">Add</button><button id="b">Add</button>');

    const found = matchStep(doc, { src: 'a.svelte:4:2', nth: 0, role: 'button', name: 'Add' });

    expect(found).toMatchObject({ by: Matched.Source });
    expect(found!.element.id).toBe('a');
  });

  it('falls back to role and accessible name when the tag moved', () => {
    const doc = page('<button data-feega-src="a.svelte:9:2" id="a">Add</button><a href="/x">Add</a>');

    const found = matchStep(doc, { src: 'a.svelte:4:2', nth: 0, role: 'button', name: 'Add' });

    expect(found).toMatchObject({ by: Matched.RoleName });
    expect(found!.element.id).toBe('a');
  });

  it('falls back to text when the role changed', () => {
    const doc = page('<a href="/x" id="a">Add</a>');

    const found = matchStep(doc, { src: 'gone:1:1', nth: 0, role: 'button', name: 'Add' });

    expect(found).toMatchObject({ by: Matched.Text });
    expect(found!.element.id).toBe('a');
  });

  it('finds nothing when the name changed', () => {
    const doc = page('<button data-feega-src="a.svelte:9:2">Create</button>');

    expect(matchStep(doc, { src: 'a.svelte:4:2', nth: 0, role: 'button', name: 'Add' })).toBeNull();
  });

  it('skips hidden elements', () => {
    const doc = page('<button hidden>Add</button>');

    expect(matchStep(doc, { src: null, role: 'button', name: 'Add' })).toBeNull();
  });
});

describe('matchStep on a card named by a heading inside it', () => {
  it('finds the card when no element has exactly that name', () => {
    const doc = page('<a href="/t" id="a"><h2>ai slop checker</h2><p>Paste a URL, get an answer.</p></a><a href="/o" id="b"><h2>ai user test</h2></a>');

    const found = matchStep(doc, { src: 'src/lib/tools.ts', name: 'ai slop checker' });

    expect(found).toMatchObject({ by: Matched.Contains });
    expect(found!.element.id).toBe('a');
  });

  it('keeps preferring the exact name over a longer one that contains it', () => {
    const doc = page('<a href="/a" id="a">download for free on Mac</a><a href="/b" id="b">download for free</a>');

    expect(matchStep(doc, { src: null, name: 'download for free' })?.element.id).toBe('b');
  });

  it('does not match a name that ends a longer word', () => {
    const doc = page('<a href="/a">preinstalled</a>');

    expect(matchStep(doc, { src: null, name: 'install' })).toBeNull();
  });
});

describe('matchStep on a source that belongs to a container', () => {
  it('finds the named control inside it', () => {
    const doc = page('<nav data-feega-src="s.tsx:1:1"><a href="/p" id="p">Profile</a><a href="/t" id="t">Team</a></nav>');

    const found = matchStep(doc, { src: 's.tsx:1:1', name: 'Team' });

    expect(found?.element.id).toBe('t');
  });

  it('keeps the element at the source when it is the named control', () => {
    const doc = page('<button data-feega-src="s.tsx:2:1" id="b">Add</button>');

    expect(matchStep(doc, { src: 's.tsx:2:1', name: 'Add' })?.element.id).toBe('b');
  });
});

describe('matchStep on a step that sends a form', () => {
  const LINK = '<nav><a href="/contact" id="link">Contact us</a></nav>';
  const step = { src: null, kind: 'submit', name: 'Contact us' };

  it('presses the button of the form, not a menu link with the same name', () => {
    const doc = page(`${LINK}<form><button id="send">Contact us</button></form>`);

    expect(matchStep(doc, step)?.element.id).toBe('send');
  });

  it('prefers the button of a form over a button outside one', () => {
    const doc = page('<button id="opener">Contact us</button><form><button id="send">Contact us</button></form>');

    expect(matchStep(doc, step)?.element.id).toBe('send');
  });

  it('finds nothing when only a link has the name', () => {
    expect(matchStep(page(LINK), step)).toBeNull();
  });

  it('looks for the same button when it only peeks', () => {
    const doc = page(`${LINK}<form><button id="send">Contact us</button></form>`);

    expect(matchStep(doc, { ...step, kind: 'peek', submits: true })?.element.id).toBe('send');
  });

  it('keeps a link the step names by its source', () => {
    const doc = page('<a href="/sent" id="link" data-feega-src="a.tsx:1:1">Contact us</a>');

    expect(matchStep(doc, { ...step, src: 'a.tsx:1:1' })?.element.id).toBe('link');
  });
});

describe('describeStep', () => {
  it('names the role and the name', () => {
    expect(describeStep({ role: 'button', name: 'Add' })).toBe("button 'Add'");
  });

  it('says element when the step has no role', () => {
    expect(describeStep({ name: 'Add' })).toBe("element 'Add'");
  });

  it('says only the source for a step with no name', () => {
    expect(describeStep({ src: 'a.svelte:4:2' })).toBe('element at a.svelte:4:2');
  });
});
