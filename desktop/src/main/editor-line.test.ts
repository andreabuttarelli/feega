import { describe, expect, it } from 'vitest';
import { readyLine, upLine } from '../../../npx/src/ready-line';
import { editorUrlIn } from './cli-process';

const URL = 'http://127.0.0.1:4100/';

describe('the editor url in a host line', () => {
  it('is read from the line printed when the editor is up, before the page', () => {
    expect(editorUrlIn(upLine(URL))).toBe(URL);
  });

  it('is read from the line printed when the page is ready', () => {
    expect(editorUrlIn(readyLine(URL))).toBe(URL);
  });

  it('is absent from any other line', () => {
    expect(editorUrlIn('feega: starting its dev server…')).toBeUndefined();
  });
});
