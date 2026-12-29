import { describe, expect, it } from 'vitest';
import { withoutText } from './app-event';

const PRIVATE = 'PRIVATE-words-of-the-message';

const GMAIL = {
  message_id: '18f',
  sender: 'Ada <ada@example.com>',
  subject: 'Refund',
  message_text: PRIVATE,
  messageText: PRIVATE,
  text: PRIVATE,
  preview: { subject: 'Refund', body: PRIVATE },
  payload: { parts: [{ body: { data: PRIVATE } }] },
  attachment_list: [{ filename: PRIVATE }],
  zorb: `${PRIVATE}\nsecond line`,
  access_token: PRIVATE
};

const SLACK = {
  channel: 'C01',
  user: 'U01',
  text: PRIVATE,
  message: PRIVATE,
  blocks: [{ type: 'rich_text', elements: [{ elements: [{ text: PRIVATE }] }] }],
  event: { channel: 'C01', text: PRIVATE, message: { text: PRIVATE } }
};

const DISCORD = {
  event_type: 'MESSAGE_CREATE',
  message: { id: '99', channel_id: 'C9', guild_id: 'G1', content: PRIVATE, timestamp: '2026-12-29T10:00:00Z', author: { id: 'U9', username: 'ada', bio: PRIVATE }, attachments: [{ url: `https://x.test/${PRIVATE}` }], embeds: [{ description: PRIVATE, fields: [{ value: PRIVATE }] }] }
};

describe('withoutText', () => {
  it('goes into a message and keeps who, where and when, never the text', () => {
    expect(withoutText(DISCORD)).toEqual({ event_type: 'MESSAGE_CREATE', message: { id: '99', channel_id: 'C9', guild_id: 'G1', timestamp: '2026-12-29T10:00:00Z', author: { id: 'U9', username: 'ada' }, embeds: [{ fields: [{}] }] } });
  });

  it.each([
    ['Gmail', GMAIL, { message_id: '18f', sender: 'Ada <ada@example.com>', subject: 'Refund', preview: { subject: 'Refund' }, payload: { parts: [{ body: {} }] } }],
    ['Slack', SLACK, { channel: 'C01', user: 'U01', blocks: [{ type: 'rich_text', elements: [{ elements: [{}] }] }], event: { channel: 'C01', message: {} } }]
  ])('keeps who and what about of a %s event, in the same shape, never the text', (_app, payload, kept) => {
    expect(withoutText(payload)).toEqual(kept);
  });
});
