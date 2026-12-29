import { Alert } from './backstop';
import { WarningKind } from './clean-saved';

export type Mail = { to: string; subject: string; text: string; html: string };

export type Mailer = {
  emailOf: (userId: string) => Promise<string | null>;
  send: (mail: Mail) => Promise<void>;
  origin: string;
};

export type Mailed = { userId: string; projectId: string; repo: string };

const pageOf = (origin: string, projectId: string): string => `${origin}/app/sandbox/${projectId}`;

const WORDS: Record<Alert | WarningKind, (repo: string, page: string, day: string) => { subject: string; text: string }> = {
  [Alert.NotSaved]: (repo, page) => ({
    subject: `Your work on ${repo} is not saved`,
    text: `Feega could not save your work on ${repo} to GitHub or keep a private copy. Your machine is still running, so nothing is lost yet. Open ${page}, connect GitHub or allow write access, and save.`
  }),
  [Alert.Lost]: (repo, page) => ({
    subject: `Your machine for ${repo} was stopped`,
    text: `Feega could not save your work on ${repo} to GitHub or keep a private copy for six hours after the machine was due to stop, so it was stopped. Changes made since the last save may be lost. Details: ${page}`
  }),
  [Alert.Removed]: (repo, page) => ({
    subject: `Your idle machine for ${repo} was removed`,
    text: `Your machine for ${repo} was idle for seven days, so Feega removed it. Your work is kept in a private copy, which Feega does not delete while it is the only copy. Open ${page} to restore it.`
  }),
  [Alert.Expiring]: (repo, page, day) => ({
    subject: `Feega Cloud: the paused copy of ${repo} will be removed on ${day}`,
    text: `You have not used ${repo} in Feega Cloud for a while. On ${day} Feega removes its paused copy. Your work is saved, and opening the project brings it back. To keep it as it is, open it before then: ${page}`
  }),
  [WarningKind.Longer]: (repo, page, day) => ({
    subject: `A private copy of your work on ${repo} is still waiting`,
    text: `The private copy of your unsaved work on ${repo} passed its 14 days. Feega keeps it until ${day} and then deletes it. To keep the work, merge or download it before then: ${page}`
  }),
  [WarningKind.Final]: (repo, page, day) => ({
    subject: `Last week for your private copy of ${repo}`,
    text: `The private copy of your unsaved work on ${repo} will be deleted on ${day}. This is the last notice. To keep the work, merge or download it before then: ${page}`
  })
};

const dayOf = (ms: number): string => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export async function sendMail(mailer: Mailer, { userId, projectId, repo }: Mailed, kind: Alert | WarningKind, deleteOnMs = 0): Promise<boolean> {
  const to = await mailer.emailOf(userId);
  if (!to) {
    return false;
  }

  const { subject, text } = WORDS[kind](repo, pageOf(mailer.origin, projectId), dayOf(deleteOnMs));
  await mailer.send({ to, subject, text, html: `<p>${text}</p>` });

  return true;
}
