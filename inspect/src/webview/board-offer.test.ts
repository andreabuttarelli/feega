import { describe, expect, it } from 'vitest';
import type { Board } from '../../../packages/boards/src/model';
import { boardOffer, postAsks, sheetOf } from './board-offer';

const board = (...contents: string[]) => ({ id: 'start-here', title: 'Start here', items: contents.map((content) => ({ content })) }) as unknown as Board;
const POST = '<canvas data-feega-shader="orb" />';

describe('a post that is still loading', () => {
  it('lands as a sheet in its own colours', () => {
    expect(sheetOf('<canvas data-feega-shader="orb" data-colour-1="#101010" data-colour-2="#ff5100" />')).toBe('radial-gradient(circle at 50% 38%, color-mix(in srgb, #ff5100 45%, #101010), #101010 58%)');
    expect(sheetOf('<div />')).toBeNull();
  });
});

describe('the chat beside a board of posts', () => {
  it('says what was made and offers two things about it', () => {
    expect(boardOffer(board(POST, POST, '<div />'), ['/', '/about', '/pricing'])).toEqual({
      line: 'Start here has 2 posts in your words and colours. Double click a title to rewrite it, or ask me.',
      asks: ['Try other colours on the posts', 'Make a post for the pricing page']
    });
  });

  it('names a page the app really has', () => {
    expect(postAsks(['/', '/privacy', '/blog/[slug]', '/how-it-works'])[1]).toBe('Make a post for the how it works page');
    expect(postAsks(['/'])[1]).toBe('Make one more post');
  });

  it('stays quiet on other boards', () => {
    expect(boardOffer(board('<div />'), ['/pricing'])).toBeNull();
    expect(boardOffer(undefined, [])).toBeNull();
  });
});
