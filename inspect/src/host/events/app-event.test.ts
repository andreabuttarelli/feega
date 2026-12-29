import { describe, expect, it } from 'vitest';
import { contentOf, withoutText } from './app-event';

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

const SHAPES: [string, string, unknown, string[]][] = [
  ['gmail', 'GMAIL_NEW_GMAIL_MESSAGE', GMAIL, ['sender: Ada', 'subject: Refund']],
  ['slack', 'SLACK_RECEIVE_MESSAGE', SLACK, ['channel: C01', 'user: U01']],
  ['discord', 'DISCORD_NEW_MESSAGE_TRIGGER', DISCORD, ['message.channel_id: C9', 'message.author.username: ada']],
  ['github', 'GITHUB_PULL_REQUEST_EVENT', { action: 'opened', number: 7, url: 'https://github.test/7', title: 'Fix', body: PRIVATE }, ['number: 7', 'title: Fix']],
  ['linear', 'LINEAR_ISSUE_CREATED_TRIGGER', { action: 'create', data: { id: 'L1', title: 'Footer', description: PRIVATE } }, ['data.id: L1', 'data.title: Footer']],
  ['notion', 'NOTION_PAGE_ADDED_TRIGGER', { page_id: 'N1', url: 'https://notion.test/N1', content: PRIVATE }, ['page_id: N1']],
  ['stripe', 'STRIPE_CHARGE_FAILED_TRIGGER', { id: 'evt_1', type: 'charge.failed', data: { object: { id: 'ch_1', amount: 1200, description: PRIVATE } } }, ['data.object.id: ch_1']],
  ['an app it never heard of', 'ZORBLAX_THING_PINGED', { zorb_id: 'z1', blob: `${PRIVATE}\nmore`, nested: { message: { body: PRIVATE, ref_id: 'r1' } } }, ['zorb_id: z1', 'nested.message.ref_id: r1']],
  ['an app that sends nothing readable', 'ZORBLAX_THING_PINGED', { text: PRIVATE }, ['Zorblax thing pinged']]
];

describe('contentOf', () => {
  it.each(SHAPES)('gives the agent something of a %s event, never the text', (_app, event, payload, kept) => {
    const content = contentOf(event, payload);

    expect(content).not.toContain(PRIVATE);
    kept.forEach((line) => expect(content).toContain(line));
  });
});
