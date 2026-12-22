import { describe, expect, it } from 'vitest';
import { SentKind, sentOf, sentText } from './sent';

describe('sentOf', () => {
  it('leaves a plain message alone', () => {
    expect(sentOf('hello', null)).toEqual({ chips: [], text: 'hello' });
  });

  it('turns the file mentions in front of the message into chips', () => {
    expect(sentOf('@src/app/note.txt\n\n@.feega/boards/a/board.json\n\nwhat is in these?', null)).toEqual({
      chips: [
        { kind: SentKind.File, label: 'note.txt' },
        { kind: SentKind.File, label: 'board.json' }
      ],
      text: 'what is in these?'
    });
  });

  it('keeps an at sign that is part of the message', () => {
    expect(sentOf('mail me @ noon', null)).toEqual({ chips: [], text: 'mail me @ noon' });
  });

  it('shows a board as a chip', () => {
    expect(sentOf('look', 'Board: Launch (b1)\nselected: none (3 items on the board)').chips).toEqual([{ kind: SentKind.Board, label: 'Launch' }]);
  });

  it('shows a page as a chip', () => {
    expect(sentOf('look', 'Page: Home (/)').chips).toEqual([{ kind: SentKind.Page, label: 'Home' }]);
  });

  it('shows an element of the page as a chip', () => {
    expect(sentOf('look', 'source: src/Hero.svelte:12:3\nselector: h1.title').chips).toEqual([{ kind: SentKind.Element, label: 'Hero.svelte:12' }]);
  });
});

describe('sentText', () => {
  it('writes the mentions the host keeps in the message', () => {
    expect(sentText('what is in it?', [{ name: 'note.txt', path: 'a/note.txt' }])).toBe('@a/note.txt\n\nwhat is in it?');
  });
});
