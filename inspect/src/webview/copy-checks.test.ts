import { describe, expect, it } from 'vitest';
import { CopyRule, QuoteStyle, copyFindings, quoteStyleOf } from './copy-checks';
import { Severity } from './site-issues';

const item = (text: string, tag = 'p', at = 'a.svelte:1:1') => ({ at, tag, text });
const rules = (items: ReturnType<typeof item>[]) => copyFindings(items).map((one) => one.rule);

describe('em dash', () => {
  it('flags any in a button, even alone', () => {
    expect(rules([item('Start free — no card', 'button')])).toEqual([CopyRule.EmDash]);
  });

  it('allows one in a paragraph, flags the second', () => {
    expect(rules([item('One — here'), item('Two — here', 'p', 'a.svelte:2:1')])).toEqual([CopyRule.EmDash, CopyRule.EmDash]);
    expect(rules([item('One — here')])).toEqual([]);
  });

  it('fixes it to a comma', () => {
    expect(copyFindings([item('Fast — and clear', 'button')])[0].fixed).toBe('Fast, and clear');
  });
});

describe('quotes', () => {
  it('learns the majority and flags the minority', () => {
    const items = [item("Don't wait"), item("It's here", 'p', 'a:2:1'), item('Don’t stop', 'p', 'a:3:1')];
    expect(quoteStyleOf(items)).toBe(QuoteStyle.Straight);
    const found = copyFindings(items);
    expect(found).toHaveLength(1);
    expect(found[0].fixed).toBe("Don't stop");
  });

  it('stays quiet when the project uses one style', () => {
    expect(rules([item("Don't"), item("It's", 'p', 'a:2:1')])).toEqual([]);
  });
});

describe('ellipsis', () => {
  it('flags it in a label but not in a loading state', () => {
    expect(rules([item('Read more…', 'a')])).toEqual([CopyRule.Ellipsis]);
    expect(rules([item('Loading…', 'p')])).toEqual([]);
  });

  it('fixes it to three dots', () => {
    expect(copyFindings([item('More…', 'a')])[0].fixed).toBe('More...');
  });
});

describe('glyphs', () => {
  it('is advisory and only past two on a page', () => {
    const two = [item('Go →', 'a'), item('Try ✨', 'button', 'a:2:1')];
    expect(rules(two)).toEqual([]);
    const three = [...two, item('See ↗', 'a', 'a:3:1')];
    expect(copyFindings(three).map((one) => one.severity)).toEqual([Severity.Info, Severity.Info, Severity.Info]);
    expect(copyFindings(three)[0].fixed).toBe('Go');
  });
});

describe('stock words', () => {
  it('flags past two on a page and offers no automatic fix', () => {
    const items = [item('Seamless setup'), item('Unlock growth', 'p', 'a:2:1'), item('Empower teams', 'p', 'a:3:1')];
    const found = copyFindings(items);
    expect(found.map((one) => one.rule)).toEqual([CopyRule.StockWord, CopyRule.StockWord, CopyRule.StockWord]);
    expect(found[0].fixed).toBeNull();
  });

  it('allows two', () => {
    expect(rules([item('Seamless setup'), item('Unlock growth', 'p', 'a:2:1')])).toEqual([]);
  });
});

describe('whitespace', () => {
  it('flags a non-breaking space in words and fixes it', () => {
    const found = copyFindings([item('Start free')]);
    expect(found[0]).toMatchObject({ rule: CopyRule.Whitespace, fixed: 'Start free' });
  });

  it('leaves the space inside a number and unit', () => {
    expect(rules([item('Only 5 GB')])).toEqual([]);
  });
});
