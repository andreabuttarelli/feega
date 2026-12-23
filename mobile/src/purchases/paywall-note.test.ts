import { describe, expect, it } from 'vitest';
import { noteOf } from './paywall-note';
import { PaywallView } from './paywall';

describe('noteOf', () => {
  it('says why Cloud is closed while it is closed', () => {
    expect(noteOf(PaywallView.NotOpen, '')).toBe('Feega Cloud isn’t open yet.');
  });

  it('is gone as soon as the plan route answers and the view sells', () => {
    expect(noteOf(PaywallView.Sell, '')).toBe('');
    expect(noteOf(PaywallView.SignInToBuy, '')).toBe('');
  });

  it('puts a purchase problem before the view note', () => {
    expect(noteOf(PaywallView.Sell, 'Something went wrong. Try again.')).toBe('Something went wrong. Try again.');
  });
});
