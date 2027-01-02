import { describe, expect, it } from 'vitest';
import { FrontDoor, chatOf, landsWide, surfaceHost } from './wide';

const at = (path: string, wide = true, host = 'mac') => ({ path, wide, host });
const computers = [
  { id: 'off', online: false },
  { id: 'mac', online: true }
];

describe('landsWide', () => {
  it('lands on opening the app, on a chat and on widening', () => {
    expect(landsWide(null, at('/'))).toBe(true);
    expect(landsWide(at('/'), at('/thread/a'))).toBe(true);
    expect(landsWide(at('/', false), at('/'))).toBe(true);
    expect(landsWide(at('/', true, ''), at('/'))).toBe(true);
  });

  it('never swaps surfaces when a chat is resized', () => {
    expect(landsWide(at('/thread/a', false), at('/thread/a'))).toBe(false);
    expect(landsWide(at('/thread/a', true, ''), at('/thread/a'))).toBe(false);
  });

  it('leaves narrow windows, other screens and the way back alone', () => {
    expect(landsWide(null, at('/', false))).toBe(false);
    expect(landsWide(null, at('/', true, ''))).toBe(false);
    expect(landsWide(null, at('/settings'))).toBe(false);
    expect(landsWide(at('/editor'), at('/'))).toBe(false);
    expect(landsWide(at('/editor'), at('/thread/a'))).toBe(false);
    expect(landsWide(at('/thread/a', false), at('/editor'))).toBe(false);
  });
});

describe('landsWide with a start screen', () => {
  const lands = (path: string) => landsWide(null, at(path), FrontDoor.Start);

  it('opens the desktop UI when a computer is connected', () => {
    expect(lands('/')).toBe(true);
  });

  it('stays on the start screen without one', () => {
    expect(landsWide(null, at('/', true, ''), FrontDoor.Start)).toBe(false);
  });

  it('stays on a chat not started yet', () => {
    expect(lands('/thread/new')).toBe(false);
  });

  it('still opens a chat in its project', () => {
    expect(lands('/thread/mac|c1')).toBe(true);
  });
});

describe('chatOf', () => {
  it('names the chat on its computer', () => {
    expect(chatOf('/thread/mac|c1')).toBe('c1');
    expect(chatOf('/thread/mac%7Cc1')).toBe('c1');
    expect(chatOf('/thread/new')).toBeUndefined();
    expect(chatOf('/')).toBeUndefined();
  });
});

describe('surfaceHost', () => {
  it('takes the online computer of the chat, or the first online one', () => {
    expect(surfaceHost('/', computers)).toBe('mac');
    expect(surfaceHost('/thread/mac|1', computers)).toBe('mac');
    expect(surfaceHost('/thread/off|1', computers)).toBe('');
    expect(surfaceHost('/', [])).toBe('');
  });
});
