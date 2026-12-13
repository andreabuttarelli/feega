import { describe, expect, it } from 'vitest';
import { Origin } from '@feega/live-edit/type-origin';
import type { TypeRow } from '@feega/live-edit/type-styles';
import { SAMPLE_TEXT, rampOf, sampleStyleOf, specsOf } from './type-preview';

const row: TypeRow = { id: 'rule:a:h1', name: 'h1', origin: Origin.Rule, family: "'Inter', sans-serif", weight: '600', size: '48px', leading: '1.05', tracking: '-0.05em', file: 'src/app.css', line: 4, col: 1 };

describe('type preview', () => {
  it('renders the sample in the exact style of the row', () => {
    expect(sampleStyleOf(row)).toBe("font-family:'Inter', sans-serif;font-weight:600;font-size:48px;line-height:1.05;letter-spacing:-0.05em");
  });

  it('leaves out what the style does not set', () => {
    expect(sampleStyleOf({ ...row, family: null, weight: null, leading: null, tracking: null })).toBe('font-size:48px');
  });

  it('lists the specs beside the sample, in a fixed order', () => {
    expect(specsOf(row)).toEqual([
      { label: 'Family', value: 'Inter' },
      { label: 'Weight', value: '600' },
      { label: 'Size', value: '48px' },
      { label: 'Line height', value: '1.05' },
      { label: 'Tracking', value: '-0.05em' }
    ]);
  });

  it('has a sample text', () => {
    expect(SAMPLE_TEXT).toBe('The quick brown fox');
  });
});

describe('weight ramp', () => {
  it('lists the weights of the loaded faces of a family', () => {
    const faces = [{ family: 'Inter', weight: '400', style: 'normal' }, { family: 'Inter', weight: '700', style: 'normal' }, { family: 'Other', weight: '300', style: 'normal' }];

    expect(rampOf('Inter', faces, [])).toEqual([400, 700]);
  });

  it('spreads a variable range over the standard stops', () => {
    expect(rampOf('Inter', [{ family: 'Inter', weight: '300 600', style: 'normal' }], [])).toEqual([300, 400, 500, 600]);
  });

  it('reads weight keywords', () => {
    expect(rampOf('Inter', [{ family: 'Inter', weight: 'normal', style: 'normal' }, { family: 'Inter', weight: 'bold', style: 'normal' }], [])).toEqual([400, 700]);
  });

  it('falls back to the weights the styles use when no face is known', () => {
    expect(rampOf('Inter', [], [row, { ...row, weight: '400' }, { ...row, family: 'Other', weight: '900' }])).toEqual([400, 600]);
  });

  it('falls back to regular alone', () => {
    expect(rampOf('Inter', [], [])).toEqual([400]);
  });
});
