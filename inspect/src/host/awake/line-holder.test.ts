import { describe, expect, it } from 'vitest';
import { Hold } from './hold-policy';
import { AwakeLine, awakeLineOf, lineHolder } from './line-holder';

describe('lineHolder', () => {
  it('says hold, then release, on the line the app reads', () => {
    const printed: string[] = [];
    const release = lineHolder((line) => printed.push(line)).hold(Hold.Turn);
    release();

    expect(printed).toEqual(['feega-awake hold', 'feega-awake release']);
    expect(printed.map(awakeLineOf)).toEqual([AwakeLine.Hold, AwakeLine.Release]);
  });

  it('ignores any other line', () => {
    expect(awakeLineOf('feega: editor ready on http://127.0.0.1:1')).toBeNull();
    expect(awakeLineOf('feega-awake sleep')).toBeNull();
  });
});
