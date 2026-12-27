import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { designFactsOf } from './site-design.js';

function pageOf(body: string, width = 1280) {
  const win = new JSDOM(`<!doctype html><body>${body}</body>`, { url: 'http://localhost:5173/' }).window as unknown as Window;
  Object.defineProperty(win, 'innerWidth', { value: width });
  for (const element of win.document.querySelectorAll<HTMLElement>('[data-box]')) {
    const [w, h] = element.dataset.box!.split('x').map(Number);
    element.getBoundingClientRect = () => ({ width: w, height: h, top: 0, left: 0, right: w, bottom: h, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  }

  return win;
}

describe('designFactsOf', () => {
  it('counts the words of each main title', () => {
    const win = pageOf('<h1 data-feega-src="src/Hero.tsx:3:5">The all in one platform that helps modern teams ship better products faster than ever</h1>');

    expect(designFactsOf(win).titles).toMatchObject([{ src: 'src/Hero.tsx:3:5', words: 15, text: 'The all in one platform that helps modern teams ship better…' }]);
  });

  it('finds sections where several buttons share the same filled look', () => {
    const win = pageOf('<section data-feega-src="src/Hero.tsx:1:1"><a style="background-color: rgb(37, 99, 235)">Start</a><button style="background-color: rgb(37, 99, 235)">Demo</button><button style="background-color: rgb(37, 99, 235)">Pricing</button></section><section><button style="background-color: rgb(37, 99, 235)">One</button></section>');

    expect(designFactsOf(win).crowded).toEqual([{ src: 'src/Hero.tsx:1:1', count: 3 }]);
  });

  it('lists the font families and text sizes in use', () => {
    const win = pageOf('<p style="font-family: Inter, sans-serif; font-size: 16px">a</p><h2 style="font-family: Georgia; font-size: 32px">b</h2><p style="font-family: Inter; font-size: 16px">c</p>');
    const facts = designFactsOf(win);

    expect(facts.fonts).toEqual(['inter', 'georgia']);
    expect(facts.sizes).toEqual([16, 32]);
  });

  it('flags filler words in visible copy', () => {
    const win = pageOf('<p data-feega-src="src/A.tsx:9:1">Our innovative, cutting-edge solution unlocks seamless growth</p>');

    expect(designFactsOf(win).slop).toEqual([{ src: 'src/A.tsx:9:1', words: ['innovative', 'cutting-edge', 'unlock', 'seamless'], text: 'Our innovative, cutting-edge solution unlocks seamless…' }]);
  });

  it('finds images with no alt attribute, and lets alt="" mark a decorative one', () => {
    const win = pageOf('<img src="/a.png" data-feega-src="src/A.tsx:1:1"><img src="/b.png" alt="">');

    expect(designFactsOf(win).noAlt).toEqual(['src/A.tsx:1:1']);
  });

  it('on a phone, finds tap targets smaller than a finger', () => {
    const win = pageOf('<a data-box="80x24" data-feega-src="src/Nav.tsx:4:1">Login</a><button data-box="120x48">Ok</button>', 390);

    expect(designFactsOf(win).smallTargets).toEqual([{ src: 'src/Nav.tsx:4:1', text: 'Login', w: 80, h: 24 }]);
  });
});
