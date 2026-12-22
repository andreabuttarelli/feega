import { describe, expect, it } from 'vitest';
import { SeatsCase, seatsCaseOf } from './seats-line';

describe('what the Pro row says about seats', () => {
  it('is the free offer when nothing is paid', () => {
    expect(seatsCaseOf({ paid: 0, editors: 2 })).toEqual({ kind: SeatsCase.Free });
    expect(seatsCaseOf({ paid: 0, editors: 0 })).toEqual({ kind: SeatsCase.Free });
  });

  it('says all seats are in use when paid and editors match', () => {
    expect(seatsCaseOf({ paid: 3, editors: 3 })).toEqual({ kind: SeatsCase.AllUsed, paid: 3 });
  });

  it('says how many are in use when seats are left over', () => {
    expect(seatsCaseOf({ paid: 3, editors: 2 })).toEqual({ kind: SeatsCase.SomeFree, paid: 3, used: 2 });
    expect(seatsCaseOf({ paid: 3, editors: 0 })).toEqual({ kind: SeatsCase.SomeFree, paid: 3, used: 0 });
  });

  it('says how many editors can only read when there are more editors than seats', () => {
    expect(seatsCaseOf({ paid: 2, editors: 5 })).toEqual({ kind: SeatsCase.Short, paid: 2, readOnly: 3 });
  });
});
