import { describe, expect, it } from 'vitest';
import { CARRY_REF_PREFIX, carryPrefixOf, carryRefOf, parseCarryRef } from './ref';

const PERSON = '3f2a9c10-aaaa-4bbb-8ccc-123456789abc';
const PLACE = 'B7D1E2F3-0000-4000-8000-000000000000';

describe('the ref a computer saves its working state to', () => {
  it('lives next to the autosave refs, never under heads or pull', () => {
    expect(CARRY_REF_PREFIX).toBe('refs/feega/carry/');
    expect(carryRefOf({ person: PERSON, place: PLACE }).startsWith('refs/feega/')).toBe(true);
  });

  it('names one ref per person and place', () => {
    const mine = carryRefOf({ person: PERSON, place: PLACE });

    expect(mine).toBe('refs/feega/carry/3f2a9c10-b7d1e2f3');
    expect(carryRefOf({ person: PERSON, place: 'other-laptop-id' })).not.toBe(mine);
    expect(carryRefOf({ person: 'someone-else-0001', place: PLACE })).not.toBe(mine);
  });

  it('gives the same ref for the same ids, in any letter case', () => {
    expect(carryRefOf({ person: PERSON.toUpperCase(), place: PLACE.toLowerCase() })).toBe(carryRefOf({ person: PERSON, place: PLACE }));
  });

  it('refuses ids that name nothing, so a ref never lands on a shared path', () => {
    expect(() => carryRefOf({ person: '', place: PLACE })).toThrow();
    expect(() => carryRefOf({ person: PERSON, place: '--//' })).toThrow();
  });

  it('reads back who and where a ref belongs to, and ignores every other ref', () => {
    expect(parseCarryRef('refs/feega/carry/3f2a9c10-b7d1e2f3')).toEqual({ person: '3f2a9c10', place: 'b7d1e2f3' });
    expect(parseCarryRef('refs/feega/autosave/site-ab12cd34')).toBeNull();
    expect(parseCarryRef('refs/heads/main')).toBeNull();
    expect(parseCarryRef('refs/feega/carry/../heads/main')).toBeNull();
  });

  it('has a prefix that holds every place of one person and nobody else', () => {
    const prefix = carryPrefixOf(PERSON);

    expect(prefix).toBe('refs/feega/carry/3f2a9c10-');
    expect(carryRefOf({ person: PERSON, place: PLACE }).startsWith(prefix)).toBe(true);
    expect(carryRefOf({ person: 'someone-else-0001', place: PLACE }).startsWith(prefix)).toBe(false);
  });
});
