export enum Clashed {
  BothChanged = 'both-changed',
  DeletedOnGithub = 'deleted-on-github',
  DeletedHere = 'deleted-here'
}

export type Clash = { path: string; copy: string | null; what: Clashed };

const SENTENCE: Record<Clashed, (clash: Clash) => string> = {
  [Clashed.BothChanged]: ({ path, copy }) => `${path} changed on GitHub and here. Your version stays, GitHub's is kept next to it as ${copy}.`,
  [Clashed.DeletedOnGithub]: ({ path }) => `${path} was deleted on GitHub and changed here. Your version is kept.`,
  [Clashed.DeletedHere]: ({ path }) => `${path} changed on GitHub and was deleted here. GitHub's version is kept.`
};

export const sentenceOf = (clash: Clash): string => SENTENCE[clash.what](clash);

const COPY_MARK = '.from-github';

export function copyNameOf(path: string, taken: ReadonlySet<string>): string {
  const slash = path.lastIndexOf('/') + 1;
  const dot = path.lastIndexOf('.');
  const split = dot > slash ? dot : path.length;

  for (let n = 1; ; n++) {
    const suffix = n === 1 ? COPY_MARK : `${COPY_MARK}-${n}`;
    const name = `${path.slice(0, split)}${suffix}${path.slice(split)}`;
    if (!taken.has(name)) {
      return name;
    }
  }
}
