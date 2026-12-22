import { describe, expect, it } from 'vitest';
import { sendMail, type Mail, type Mailer } from './alert-mail';
import { Alert } from './backstop';
import { WarningKind } from './clean-saved';

function mailer(email: string | null) {
  const sent: Mail[] = [];
  const asked: string[] = [];
  const port: Mailer = { emailOf: async (userId) => (asked.push(userId), email), send: async (mail) => void sent.push(mail), origin: 'https://oh.feega.app' };

  return { sent, asked, port };
}

const DELETE_ON = Date.UTC(2027, 1, 20);
const who = { userId: 'ada', projectId: 'p1', repo: 'acme/site' };

describe('the emails about saving', () => {
  it('goes to the person who created the machine and links the project page', async () => {
    const { sent, asked, port } = mailer('ada@example.com');

    expect(await sendMail(port, who, Alert.NotSaved)).toBe(true);
    expect(asked).toEqual(['ada']);
    expect(sent[0]).toMatchObject({ to: 'ada@example.com', subject: 'Your work on acme/site is not saved' });
    expect(sent[0].text).toContain('https://oh.feega.app/app/sandbox/p1');
  });

  it.each([Alert.Lost, WarningKind.Longer, WarningKind.Final])('has its own words for %s', async (kind) => {
    const { sent, port } = mailer('ada@example.com');
    await sendMail(port, who, kind, DELETE_ON);

    expect(sent[0].subject).toContain('acme/site');
    expect(sent[0].text).toContain('/app/sandbox/p1');
  });

  it('sends nothing when the person has no address', async () => {
    const { sent, port } = mailer(null);

    expect(await sendMail(port, who, Alert.Lost)).toBe(false);
    expect(sent).toEqual([]);
  });

  it.each([WarningKind.Longer, WarningKind.Final])('names the exact day the copy is deleted in the %s notice', async (kind) => {
    const { sent, port } = mailer('ada@example.com');
    await sendMail(port, who, kind, DELETE_ON);

    expect(sent[0].text).toContain('20 February 2027');
    expect(sent[0].text).toContain('merge or download');
  });
});
