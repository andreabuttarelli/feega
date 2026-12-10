export enum Code {
  Installed = 'installed',
  Missing = 'missing'
}

export type SiteGuess = { origin: string; source: string };

export type HandoffFacts = {
  site: string | null;
  sites: SiteGuess[];
  studio: string | null;
  role: string | null;
  code: Code;
  keyNames: string[];
  framework: string | null;
  headers: string | null;
  feega: string;
};
