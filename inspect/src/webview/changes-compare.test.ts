import { describe, expect, it } from 'vitest';
import { AS_TAKEN, Shown, showFor } from './changes-compare';

const both = { before: 'b', after: 'a' };
const taken = { device: AS_TAKEN, theme: AS_TAKEN, language: AS_TAKEN };

describe('showFor', () => {
  it('shows the recorded pictures when the choice is as taken', () => {
    expect(showFor(taken, both)).toEqual({ kind: Shown.Pictures, before: 'b', after: 'a' });
  });

  it('says there is no before for any other device, theme or language', () => {
    expect(showFor({ ...taken, device: 'phone' }, both).kind).toBe(Shown.NoBefore);
    expect(showFor({ ...taken, theme: 'dark' }, both).kind).toBe(Shown.NoBefore);
    expect(showFor({ ...taken, language: 'it' }, both).kind).toBe(Shown.NoBefore);
  });

  it('waits while the pictures are asked for', () => {
    expect(showFor(taken, undefined).kind).toBe(Shown.Loading);
  });

  it('says there is no picture when none was taken', () => {
    expect(showFor(taken, null).kind).toBe(Shown.NoPicture);
    expect(showFor(taken, { before: null, after: 'a' }).kind).toBe(Shown.NoPicture);
  });
});
