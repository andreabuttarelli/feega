import { describe, expect, it } from 'vitest';
import { composerEnd } from './composer-end';

describe('the buttons at the end of the composer', () => {
  it.each([
    ['empty', { busy: false, filled: false, sendable: false, mic: true }, { mic: true, stop: false, send: false }],
    ['filled', { busy: false, filled: true, sendable: true, mic: true }, { mic: true, stop: false, send: true }],
    ['working and empty', { busy: true, filled: false, sendable: false, mic: true }, { mic: true, stop: true, send: false }],
    ['working and typing', { busy: true, filled: true, sendable: true, mic: true }, { mic: true, stop: true, send: true }],
    ['no dictation, empty', { busy: false, filled: false, sendable: false, mic: false }, { mic: false, stop: false, send: true }],
    ['no dictation, working', { busy: true, filled: false, sendable: false, mic: false }, { mic: false, stop: true, send: false }]
  ])('%s', (_name, composer, end) => {
    expect(composerEnd(composer)).toEqual(end);
  });
});
