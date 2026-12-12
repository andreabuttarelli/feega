import { describe, expect, it } from 'vitest';
import { LINKS } from '../messages';
import { cardLinks } from './canvas-links';

const WIN = {} as Window;
const OTHER = {} as Window;
const ORIGIN = 'http://127.0.0.1:5173';
const event = (over: object) => ({ origin: ORIGIN, source: WIN, data: { type: LINKS, paths: ['/blog/a'] }, ...over }) as MessageEvent;

describe('cardLinks', () => {
  it('reads the links a card page reports', () => {
    expect(cardLinks(event({}), [WIN])).toEqual(['/blog/a']);
  });

  it('ignores a window that is not a card', () => {
    expect(cardLinks(event({ source: OTHER }), [WIN])).toBeNull();
  });

  it('ignores other messages and foreign origins', () => {
    expect(cardLinks(event({ data: { type: 'x' } }), [WIN])).toBeNull();
    expect(cardLinks(event({ origin: 'https://evil.test' }), [WIN])).toBeNull();
  });
});
