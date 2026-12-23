import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export enum Consent {
  Unasked = 'unasked',
  On = 'on',
  Off = 'off'
}

export enum Repo {
  Private = 'private',
  Public = 'public',
  Unknown = 'unknown'
}

export type ConsentStore = { read: () => Consent; write: (consent: Consent) => void };

export const FIRST_TIME_SENTENCE: Record<Repo, string> = {
  [Repo.Private]: 'Feega can keep a copy of your unsaved work in your own GitHub repository, so you can pick it up in Cloud or on your phone. Your files are never touched, and files with secrets stay on this computer.',
  [Repo.Unknown]: 'Feega keeps a copy of your work, on your GitHub for a private repository and with Feega for a public one, so you can carry on from Cloud or your phone. Your files are never touched, and files with secrets stay on this computer.',
  [Repo.Public]: 'Feega can keep a copy of your unsaved work with Feega, so you can pick it up in Cloud or on your phone. It is not published on GitHub. Your files are never touched, and files with secrets stay on this computer.'
};

const FILE = 'feega-carry-consent.json';

const KNOWN = new Set<string>([Consent.On, Consent.Off]);

export function fileConsent(gitDir: string): ConsentStore {
  const path = join(gitDir, FILE);

  return {
    read: () => {
      if (!existsSync(path)) {
        return Consent.Unasked;
      }

      try {
        const { consent } = JSON.parse(readFileSync(path, 'utf8')) as { consent?: string };

        return consent && KNOWN.has(consent) ? (consent as Consent) : Consent.Unasked;
      } catch {
        return Consent.Unasked;
      }
    },
    write: (consent) => writeFileSync(path, JSON.stringify({ consent }))
  };
}
