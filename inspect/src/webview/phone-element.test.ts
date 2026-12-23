import { describe, expect, it } from 'vitest';
import { Detent, Fold, Kind, Tile, centerFor, pageName, sideRows, colourRowOf, detentAfter, foldsOf, kindOf, keyboardInset, nameOf, scrollFor, tilesOf } from './phone-element';

const facts = (tag: string, ownText = false, elements = 0, display = 'block') => ({ tag, ownText, elements, display, inlineText: false });

describe('kindOf', () => {
  it('names the element a person sees, not its tag', () => {
    expect(kindOf(facts('h1', true))).toBe(Kind.Heading);
    expect(kindOf(facts('button', true))).toBe(Kind.Button);
    expect(kindOf(facts('a', true))).toBe(Kind.Link);
    expect(kindOf(facts('p', true))).toBe(Kind.Text);
    expect(kindOf(facts('img'))).toBe(Kind.Image);
    expect(kindOf(facts('svg'))).toBe(Kind.Icon);
    expect(kindOf(facts('input'))).toBe(Kind.Field);
    expect(kindOf(facts('section', false, 3))).toBe(Kind.Box);
  });

  it('says it in plain words', () => {
    expect(nameOf(Kind.Heading)).toBe('heading');
    expect(nameOf(Kind.Box)).toBe('section');
  });
});

describe('tilesOf', () => {
  it('a button gets colour, text, size, space and corners', () => {
    expect(tilesOf(Kind.Button)).toEqual([Tile.Colour, Tile.Text, Tile.Size, Tile.Space, Tile.Corners]);
  });

  it('plain text does not offer corners', () => {
    expect(tilesOf(Kind.Text)).not.toContain(Tile.Corners);
  });

  it('an image offers the image itself and a link has its address', () => {
    expect(tilesOf(Kind.Image)).toContain(Tile.Image);
    expect(tilesOf(Kind.Link)).toContain(Tile.Link);
  });

});

describe('colourRowOf', () => {
  it('text is coloured by its ink, a button by its fill', () => {
    expect(colourRowOf(Kind.Heading)).toBe('color');
    expect(colourRowOf(Kind.Button)).toBe('fill');
    expect(colourRowOf(Kind.Box)).toBe('fill');
    expect(colourRowOf(Kind.Icon)).toBe('icon-colour');
  });
});

describe('detentAfter', () => {
  it('a pull up from low goes tall', () => {
    expect(detentAfter(Detent.Low, -90)).toBe(Detent.Tall);
  });

  it('a pull down from tall goes low', () => {
    expect(detentAfter(Detent.Tall, 90)).toBe(Detent.Low);
  });

  it('a pull down from low closes', () => {
    expect(detentAfter(Detent.Low, 90)).toBe(Detent.Closed);
  });

  it('a small move stays where it was', () => {
    expect(detentAfter(Detent.Low, -20)).toBe(Detent.Low);
    expect(detentAfter(Detent.Tall, 20)).toBe(Detent.Tall);
  });
});

describe('scrollFor', () => {
  const view = { visibleTop: 100, visibleBottom: 500 };

  it('an element in view does not move the page', () => {
    expect(scrollFor({ top: 200, bottom: 300, ...view })).toBe(0);
  });

  it('an element under the sheet scrolls up into view', () => {
    expect(scrollFor({ top: 520, bottom: 600, ...view })).toBe(116);
  });

  it('an element above the view scrolls back down', () => {
    expect(scrollFor({ top: 40, bottom: 90, ...view })).toBe(-76);
  });

  it('an element taller than the view keeps its top in sight', () => {
    expect(scrollFor({ top: 300, bottom: 900, ...view })).toBe(184);
  });
});

describe('keyboardInset', () => {
  it('is what the keyboard takes from the bottom of the screen', () => {
    expect(keyboardInset({ innerHeight: 844, viewHeight: 520, offsetTop: 0 })).toBe(324);
  });

  it('a scrolled visual viewport does not count twice', () => {
    expect(keyboardInset({ innerHeight: 844, viewHeight: 520, offsetTop: 100 })).toBe(224);
  });

  it('never goes below zero', () => {
    expect(keyboardInset({ innerHeight: 844, viewHeight: 844, offsetTop: 0 })).toBe(0);
    expect(keyboardInset({ innerHeight: 800, viewHeight: 844, offsetTop: 0 })).toBe(0);
  });
});

describe('centerFor', () => {
  const view = { visibleTop: 100, visibleBottom: 500 };

  it('moves the middle of the element to the middle of what is left visible', () => {
    expect(centerFor({ top: 150, bottom: 250, ...view })).toBe(-100);
    expect(centerFor({ top: 400, bottom: 480, ...view })).toBe(140);
  });

  it('an element taller than the view keeps its top in sight', () => {
    expect(centerFor({ top: 300, bottom: 1100, ...view })).toBe(184);
  });
});

describe('foldsOf', () => {
  it('names the groups in plain words, size first', () => {
    expect(foldsOf(Kind.Button)).toEqual([Fold.Size, Fold.Space, Fold.Text, Fold.Background, Fold.Border, Fold.Effects]);
  });

  it('an image has no text and a link has its address', () => {
    expect(foldsOf(Kind.Image)).not.toContain(Fold.Text);
    expect(foldsOf(Kind.Link)).toContain(Fold.Link);
  });
});

describe('pageName', () => {
  it('names a page the way a person says it', () => {
    expect(pageName('/')).toBe('home');
    expect(pageName('/about')).toBe('about');
    expect(pageName('/blog/first-post')).toBe('blog / first post');
  });
});

describe('sideRows', () => {
  it('keeps the linked padding until each side is asked for', () => {
    expect(sideRows(['padding-all', 'gap'], false)).toEqual(['padding-all', 'gap']);
  });

  it('swaps the linked padding for the four sides', () => {
    expect(sideRows(['padding-all', 'gap'], true)).toEqual(['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'gap']);
  });
});
