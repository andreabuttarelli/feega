import { beforeEach, describe, expect, it } from 'vitest';
import { remember, takeThread, threadLines, threadShown } from './thread';

describe('the first screen thread', () => {
  beforeEach(() => void takeThread());

  it('goes to the first project that opens', () => {
    remember('you', 'ciao');
    remember('feego', 'hi');

    expect(takeThread()).toEqual([{ from: 'you', text: 'ciao' }, { from: 'feego', text: 'hi' }]);
  });

  it('starts empty for the second project', () => {
    remember('you', 'ciao');
    takeThread();

    expect(takeThread()).toEqual([]);
    expect(threadShown()).toEqual([]);
  });

  it('carries nothing when the person wrote nothing', () => {
    remember('feego', 'what are we making?');

    expect(threadLines()).toEqual([]);
    expect(takeThread()).toEqual([]);
    expect(threadShown()).toEqual([]);
  });
});
