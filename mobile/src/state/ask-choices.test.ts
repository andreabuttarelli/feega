import { describe, expect, it } from 'vitest';
import { askChoices } from './ask-choices';

const yes = { id: 'a', name: 'Yes', allows: true };
const always = { id: 'b', name: 'Yes, allow all edits in proj/ during this session', allows: true };
const no = { id: 'c', name: 'No', allows: false };

describe('askChoices', () => {
  it('keeps the options that outlast the request out of the quick pair', () => {
    expect(askChoices([yes, always, no])).toEqual({ quick: [yes, no], hidden: true });
  });

  it('hides nothing when there are only Yes and No', () => {
    expect(askChoices([yes, no])).toEqual({ quick: [yes, no], hidden: false });
  });
});
