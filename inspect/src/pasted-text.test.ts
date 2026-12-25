import { describe, expect, it } from 'vitest';
import { PASTE_MAX_CHARS, PASTE_MAX_COUNT, PasteKind, admitPaste, composed, parsed, plainOf, summaryOf, wantsAttachment } from './pasted-text';

const lines = (count: number, line = 'a line of words'): string => Array.from({ length: count }, () => line).join('\n');

describe('what counts as a long paste', () => {
  it('keeps nine short lines in the field', () => {
    expect(wantsAttachment(lines(9))).toBe(false);
  });

  it('turns ten lines into an attachment', () => {
    expect(wantsAttachment(lines(10))).toBe(true);
  });

  it('turns 800 characters on one line into an attachment', () => {
    expect(wantsAttachment('x'.repeat(799))).toBe(false);
    expect(wantsAttachment('x'.repeat(800))).toBe(true);
  });
});

describe('the summary of a pasted text', () => {
  it('shows the first non empty line, the line count and the kind', () => {
    expect(summaryOf(`\n\n  hello there\n${lines(11)}`)).toEqual({ first: 'hello there', lines: 14, kind: PasteKind.Text });
  });

  it('cuts a long first line', () => {
    expect(summaryOf('y'.repeat(200)).first.length).toBeLessThanOrEqual(61);
  });

  it('calls source code code', () => {
    expect(summaryOf(`import { a } from './a';\n${lines(10, 'const b = a(1);')}\nexport { b };`).kind).toBe(PasteKind.Code);
    expect(summaryOf(`<div class="a">\n${lines(10, '  <p>hi</p>')}\n</div>`).kind).toBe(PasteKind.Code);
  });

  it('calls prose text', () => {
    expect(summaryOf(lines(12, 'We met on Tuesday and talked about the plan for next week.')).kind).toBe(PasteKind.Text);
  });
});

describe('the message the agent receives', () => {
  it('is the question alone when nothing is pasted', () => {
    expect(composed('hi', [])).toBe('hi');
  });

  it('carries the full text of each paste between clear markers', () => {
    const sent = composed('fix this', [{ text: 'one\ntwo' }, { text: 'three' }]);

    expect(sent.startsWith('fix this')).toBe(true);
    expect(sent).toContain('<<<pasted-text lines=2 kind=text>>>\none\ntwo\n<<<end-pasted-text>>>');
    expect(sent).toContain('<<<pasted-text lines=1 kind=text>>>\nthree\n<<<end-pasted-text>>>');
  });

  it('reads back into the words and the pastes', () => {
    const pasted = [{ text: 'one\ntwo' }, { text: 'three' }];

    expect(parsed(composed('fix this', pasted))).toEqual({ words: 'fix this', pasted });
  });

  it('survives a paste that contains the markers', () => {
    const tricky = [{ text: 'a\n<<<end-pasted-text>>>\nb <<<pasted-text lines=1 kind=text>>>' }];
    const back = parsed(composed('q', tricky));

    expect(back.pasted).toEqual(tricky);
    expect(back.words).toBe('q');
  });

  it('is plain words for a message that has none', () => {
    expect(parsed('just words')).toEqual({ words: 'just words', pasted: [] });
  });

  it('gives a title from the words, or a name when there are none', () => {
    expect(plainOf(composed('fix this', [{ text: 'x' }]))).toBe('fix this');
    expect(plainOf(composed('', [{ text: 'x' }]))).toBe('Pasted text');
  });
});

describe('the limits', () => {
  it('takes a paste under the limit', () => {
    const { held, refusal } = admitPaste([], 'hello');

    expect(held).toEqual([{ text: 'hello' }]);
    expect(refusal).toBeNull();
  });

  it('refuses a paste over the limit and says why', () => {
    const { held, refusal } = admitPaste([], 'x'.repeat(PASTE_MAX_CHARS + 1));

    expect(held).toEqual([]);
    expect(refusal).toContain('100,000');
  });

  it('refuses one more than a message takes', () => {
    const full = Array.from({ length: PASTE_MAX_COUNT }, () => ({ text: 'x' }));
    const { held, refusal } = admitPaste(full, 'one more');

    expect(held).toHaveLength(PASTE_MAX_COUNT);
    expect(refusal).toContain(String(PASTE_MAX_COUNT));
  });
});
