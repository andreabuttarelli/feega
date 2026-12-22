import { Alert } from './backstop';

export type Mail = { to: string; subject: string; text: string; html: string };

export type Mailer = {
  emailOf: (userId: string) => Promise<string | null>;
  send: (mail: Mail) => Promise<void>;
  origin: string;
};

export type Mailed = { userId: string; projectId: string; repo: string };

export enum Kept {
  Longer = 'longer'
}

const pageOf = (origin: string, projectId: string): string => `${origin}/app/sandbox/${projectId}`;

const WORDS: Record<Alert | Kept, (repo: string, page: string) => { subject: string; text: string }> = {
  [Alert.NotSaved]: (repo, page) => ({
    subject: `Your work on ${repo} is not saved`,
    text: `Feega could not save your work on ${repo} to GitHub or keep a private copy. Your machine is still running, so nothing is lost yet. Open ${page}, connect GitHub or allow write access, and save.`
  }),
  [Alert.Lost]: (repo, page) => ({
    subject: `Your machine for ${repo} was stopped`,
    text: `Feega could not save your work on ${repo} to GitHub or keep a private copy for six hours after the machine was due to stop, so it was stopped. Changes made since the last save may be lost. Details: ${page}`
  }),
  [Kept.Longer]: (repo, page) => ({
    subject: `A private copy of your work on ${repo} is still waiting`,
    text: `The private copy of your unsaved work on ${repo} passed its 14 days. Feega keeps it until day 60 so you can still download it: ${page}`
  })
};

export async function sendMail(mailer: Mailer, { userId, projectId, repo }: Mailed, kind: Alert | Kept): Promise<boolean> {
  const to = await mailer.emailOf(userId);
  if (!to) {
    return false;
  }

  const { subject, text } = WORDS[kind](repo, pageOf(mailer.origin, projectId));
  await mailer.send({ to, subject, text, html: `<p>${text}</p>` });

  return true;
}
