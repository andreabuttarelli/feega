import { describe, expect, it } from 'vitest';
import { Verdict, assetOf, pinLine, verdictOf } from './dictate-helper.mjs';

const hash = 'a'.repeat(64);
const tarSha = 'b'.repeat(64);

describe('reusing a built dictation helper', () => {
  it('names the asset after the inputs hash', () => {
    expect(assetOf(hash)).toBe(`dictation-${hash}.tar`);
  });

  it('accepts a download whose sha256 is the pinned one', () => {
    expect(verdictOf({ hash, pin: pinLine(hash, tarSha), tarSha })).toBe(Verdict.Use);
  });

  it('refuses a swapped asset', () => {
    expect(verdictOf({ hash, pin: pinLine(hash, tarSha), tarSha: 'c'.repeat(64) })).toBe(Verdict.Swapped);
  });

  it('builds when the pin belongs to other sources', () => {
    expect(verdictOf({ hash, pin: pinLine('d'.repeat(64), tarSha), tarSha })).toBe(Verdict.Build);
  });

  it('builds when there is no pin', () => {
    expect(verdictOf({ hash, pin: '', tarSha })).toBe(Verdict.Build);
  });

  it('builds when the asset is not there yet', () => {
    expect(verdictOf({ hash, pin: pinLine(hash, tarSha), tarSha: undefined })).toBe(Verdict.Build);
  });
});
