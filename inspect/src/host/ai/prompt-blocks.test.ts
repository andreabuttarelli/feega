import { describe, expect, it } from 'vitest';
import { promptBlocks } from './prompt-blocks';

const png = { mimeType: 'image/png', data: 'iVBORw0K' };
const jpg = { mimeType: 'image/jpeg', data: '/9j/4AAQ' };

describe('the prompt sent to the agent', () => {
  it('puts every image block before the text, each with its own type', () => {
    expect(promptBlocks('look', [png, jpg], true)).toEqual([
      { type: 'image', data: 'iVBORw0K', mimeType: 'image/png' },
      { type: 'image', data: '/9j/4AAQ', mimeType: 'image/jpeg' },
      { type: 'text', text: 'look' }
    ]);
  });

  it('is only the text when there are no images', () => {
    expect(promptBlocks('look', [], true)).toEqual([{ type: 'text', text: 'look' }]);
  });

  it('drops the images for an agent that cannot take them', () => {
    expect(promptBlocks('look', [png], false)).toEqual([{ type: 'text', text: 'look' }]);
  });
});
