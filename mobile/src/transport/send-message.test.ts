import { describe, expect, it } from 'vitest';
import { sendMessage } from './send-message';

describe('the message that sends a chat turn', () => {
  it('carries the text, the context and the chat', () => {
    expect(sendMessage('c1', 'hi', { context: 'Page: x', files: [] })).toEqual({ kind: 'ai-send', text: 'hi', context: 'Page: x', images: [], chat: 'c1' });
  });

  it('carries project files by path', () => {
    expect(sendMessage('c1', 'hi', { context: null, files: [{ name: 'a.ts', path: 'src/a.ts' }] })).toMatchObject({ files: [{ name: 'a.ts', path: 'src/a.ts' }] });
  });

  it('carries the pictures as type and data only', () => {
    const message = sendMessage('c1', 'what is this?', { context: null, files: [], pictures: [{ mimeType: 'image/jpeg', data: 'AAAA' }] });

    expect(message.images).toEqual([{ mimeType: 'image/jpeg', data: 'AAAA' }]);
  });

  it('sends nothing extra when there is no attachment', () => {
    expect(sendMessage('c1', 'hi')).toEqual({ kind: 'ai-send', text: 'hi', context: null, images: [], chat: 'c1' });
  });
});
