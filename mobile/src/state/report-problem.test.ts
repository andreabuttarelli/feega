import { describe, expect, it } from 'vitest';
import { reportLink } from './report-problem';

describe('reportLink', () => {
  it('mails support with the chat id and no content', () => {
    const link = reportLink('chat-42');

    expect(link.startsWith('mailto:support@feega.app?')).toBe(true);
    expect(decodeURIComponent(link)).toContain('chat-42');
    expect(decodeURIComponent(link)).toContain('Add what went wrong');
  });
});
