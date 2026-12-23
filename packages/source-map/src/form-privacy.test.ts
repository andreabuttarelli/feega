import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { showsPrivateForm } from './form-privacy.js';

const docOf = (body: string) => new JSDOM(`<!doctype html><body>${body}</body>`).window.document;

const focused = (doc: Document, selector: string) => {
  (doc.querySelector(selector) as HTMLElement).focus();

  return doc;
};

describe('a page whose picture would show a private form', () => {
  it('is one with an email field focused and filled', () => {
    expect(showsPrivateForm(focused(docOf('<input type="email" value="a@b.co">'), 'input'))).toBe(true);
  });

  it('is one with a card field focused', () => {
    expect(showsPrivateForm(focused(docOf('<input autocomplete="cc-number" value="4242">'), 'input'))).toBe(true);
  });

  it('is one with a password typed in', () => {
    expect(showsPrivateForm(docOf('<input type="password" value="hunter2">'))).toBe(true);
  });

  it('is not an empty email field', () => {
    expect(showsPrivateForm(focused(docOf('<input type="email">'), 'input'))).toBe(false);
  });

  it('is not a plain page', () => {
    expect(showsPrivateForm(docOf('<h1>Northwind</h1><input type="text" value="x">'))).toBe(false);
  });
});
