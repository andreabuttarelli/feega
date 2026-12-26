import { describe, expect, it } from 'vitest';
import { ROWS, Section } from './controls';
import { Detent, Kind, Tile, centerFor, followFor, pageName, eachOf, colourRowOf, detentAfter, foldsOf, kindOf, keyboardInset, nameOf, rowsOf, scrollFor, tilesOf } from './phone-element';
import { Role, sectionsOf } from './roles';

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
  it('always ends with more, in two rows that fit the width', () => {
    Object.values(Kind).forEach((kind) => {
      expect(tilesOf(kind).at(-1)).toBe(Tile.More);
      expect(tilesOf(kind).length).toBeLessThanOrEqual(8);
    });
  });

  it('a button keeps its text colour beside its text', () => {
    expect(rowsOf(Tile.Text, Kind.Button)[0]).toBe('color');
    expect(rowsOf(Tile.Text, Kind.Heading)).not.toContain('color');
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

describe('scrollFor on an element that fills the view', () => {
  it('leaves the page where the person was looking', () => {
    expect(scrollFor({ top: -400, bottom: 900, visibleTop: 100, visibleBottom: 500 })).toBe(0);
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

describe('followFor', () => {
  const span = { top: 0, visibleTop: 100, visibleBottom: 400 };

  it('moves a text that grew under the done bar by the lines it gained', () => {
    expect(followFor(58, { ...span, bottom: 460 })).toBe(58);
  });

  it('stays still when the text still fits or got shorter', () => {
    expect(followFor(58, { ...span, bottom: 300 })).toBe(0);
    expect(followFor(-58, { ...span, bottom: 460 })).toBe(0);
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
  const ROLE: Record<Kind, Role> = { [Kind.Heading]: Role.Text, [Kind.Text]: Role.Text, [Kind.Button]: Role.Text, [Kind.Link]: Role.Text, [Kind.Image]: Role.Media, [Kind.Icon]: Role.Icon, [Kind.Field]: Role.Input, [Kind.List]: Role.Container, [Kind.Box]: Role.Container };
  const NOT_A_ROW = ['font-family', 'fill-image'];

  it.each(Object.values(Kind))('leaves no option of the desktop bar out for a %s', (kind) => {
    const role = ROLE[kind];
    const wanted = ROWS.filter((row) => sectionsOf(role).includes(row.section) && !row.hidden && !row.group && !NOT_A_ROW.includes(row.name)).map((row) => row.name);
    const offered = [colourRowOf(kind), ...tilesOf(kind).flatMap((tile) => rowsOf(tile, kind)), ...foldsOf(kind, role).flatMap((fold) => fold.names)];

    expect(wanted.filter((name) => !offered.includes(name))).toEqual([]);
  });

  it('does not repeat what a tile already has', () => {
    expect(foldsOf(Kind.Heading, Role.Text).map((fold) => fold.section)).not.toContain(Section.Size);
  });
});

describe('pageName', () => {
  it('names a page the way a person says it', () => {
    expect(pageName('/')).toBe('home');
    expect(pageName('/about')).toBe('about');
    expect(pageName('/blog/first-post')).toBe('blog / first post');
  });
});

describe('eachOf', () => {
  it('keeps the linked padding until each side is asked for', () => {
    expect(eachOf('padding-all', false)).toEqual(['padding-all']);
  });

  it('swaps the linked padding for the four sides, and leaves the rest', () => {
    expect(eachOf('padding-all', true)).toEqual(['padding-top', 'padding-right', 'padding-bottom', 'padding-left']);
    expect(eachOf('gap', true)).toEqual(['gap']);
  });
});
