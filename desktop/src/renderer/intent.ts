export enum ActionId {
  OpenProject = 'open-project',
  OpenFolder = 'open-folder',
  NewProduct = 'new-product',
  BringFigma = 'bring-figma',
  BringPenpot = 'bring-penpot',
  CloneGithub = 'clone-github',
  OpenSettings = 'open-settings',
  SignIn = 'sign-in',
  Update = 'update'
}

export enum Place {
  Open = 'open',
  Recent = 'recent',
  Cloud = 'cloud'
}

export type Candidate = { key: string; name: string; place: Place };

export type Step = { action: ActionId; arg: string; label: string; follow: string };

export type Outcome = { kind: 'do'; step: Step } | { kind: 'pick'; steps: Step[] } | { kind: 'none' };

const OPEN_VERBS = /\b(open|apri|aprimi|riapri|vai|go|switch|passa|cambia|torna|work on|lavora)\b/;
const NEW_VERBS = /\b(voglio|vorrei|facciamo|fammi|creami|crea|costruisci|costruiamo|build|make|create|new product|new app|nuovo prodotto|nuova app|una nuova|un nuovo)\b/;
const FOLDER_WORDS = /\b(folder|cartella|directory)\b/;
const SETTINGS_WORDS = /\b(settings|impostazioni|preferenze|preferences)\b/;
const SIGN_IN_WORDS = /\b(sign in|signin|log in|login|accedi|accesso)\b/;
const UPDATE_WORDS = /\b(update|updates|aggiorna|aggiornamento|aggiornamenti)\b/;
const FIGMA_WORDS = /\bfigma\b/;
const PENPOT_WORDS = /\bpenpot\b/;
export const FIGMA_LINK = /https?:\/\/(?:www\.)?figma\.com\/\S+/i;
export const PENPOT_LINK = /https?:\/\/(?:[\w-]+\.)?penpot\.app\/\S+/i;
const GITHUB_LINK = /(?:https?:\/\/(?:www\.)?github\.com\/[\w.-]+\/[\w.-]+(?:\.git)?|git@github\.com:[\w.-]+\/[\w.-]+(?:\.git)?)/i;
const PATH = /^(?:~|\/|[A-Za-z]:[\\/])[^\s].*$/;
const SPLITTERS = /\s*,\s+|\s+(?:and then|and|then|e poi|poi|e)\s+/;
const STOPWORDS = new Set(['open', 'apri', 'aprimi', 'riapri', 'vai', 'go', 'to', 'the', 'a', 'il', 'lo', 'la', 'le', 'un', 'una', 'su', 'a', 'al', 'project', 'progetto', 'one', 'please', 'per', 'favore', 'switch', 'passa', 'cambia', 'torna', 'work', 'on', 'lavora', 'my', 'mio', 'mia', 'in', 'di']);
const MAX_PICKS = 4;
const MAX_NAME_WORDS = 2;
const TYPO_SHORT = 1;
const TYPO_LONG = 2;
const SHORT_NAME = 5;
const MIN_PART = 3;

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

const distance = (a: string, b: string): number => {
  const row = Array.from({ length: b.length + 1 }, (_, at) => at);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }

  return row[b.length];
};

const partsOf = (name: string) => plain(name).split(/[^a-z0-9]+/).filter((part) => part.length >= MIN_PART);

const tolerance = (word: string) => (word.length > SHORT_NAME ? TYPO_LONG : TYPO_SHORT);

const scoreWord = (word: string, candidate: Candidate): number => {
  const name = plain(candidate.name);
  if (name === word) {
    return 4;
  }
  if (name.includes(word) || (name.length >= MIN_PART && word.includes(name))) {
    return 3;
  }

  return partsOf(candidate.name).some((part) => distance(part, word) <= tolerance(part)) || distance(name, word) <= tolerance(word) ? 2 : 0;
};

const queryWords = (text: string) =>
  plain(text)
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0 && !STOPWORDS.has(word));

const projectsFor = (text: string, candidates: Candidate[]): Candidate[] => {
  const words = queryWords(text);
  if (words.length === 0) {
    return [];
  }
  const scored = candidates.map((candidate) => ({ candidate, score: Math.min(...words.map((word) => scoreWord(word, candidate))) || Math.max(...words.map((word) => scoreWord(word, candidate))) }));
  const top = Math.max(0, ...scored.map((one) => one.score));

  return top === 0 ? [] : scored.filter((one) => one.score === top).map((one) => one.candidate);
};

const stepFor = (action: ActionId, arg: string, label: string, follow = ''): Step => ({ action, arg, label, follow });

const openStep = (candidate: Candidate, follow: string) => stepFor(ActionId.OpenProject, candidate.key, candidate.name, follow);

const linkOutcome = (text: string): Outcome | null => {
  const figma = text.match(FIGMA_LINK)?.[0];
  if (figma) {
    return { kind: 'do', step: stepFor(ActionId.BringFigma, figma, 'Figma') };
  }
  const penpot = text.match(PENPOT_LINK)?.[0];
  if (penpot) {
    return { kind: 'do', step: stepFor(ActionId.BringPenpot, penpot, 'Penpot') };
  }
  const github = text.match(GITHUB_LINK)?.[0];

  return github ? { kind: 'do', step: stepFor(ActionId.CloneGithub, github, github) } : null;
};

const projectOutcome = (text: string, candidates: Candidate[], follow: string): Outcome | null => {
  const found = projectsFor(text, candidates);
  if (found.length === 0) {
    return null;
  }

  return found.length === 1 ? { kind: 'do', step: openStep(found[0], follow) } : { kind: 'pick', steps: found.slice(0, MAX_PICKS).map((one) => openStep(one, follow)) };
};

const NAMED: Array<[RegExp, ActionId, string]> = [
  [SETTINGS_WORDS, ActionId.OpenSettings, 'settings'],
  [SIGN_IN_WORDS, ActionId.SignIn, 'sign in'],
  [UPDATE_WORDS, ActionId.Update, 'updates']
];

export const matchIntent = (raw: string, candidates: Candidate[]): Outcome => {
  const text = raw.trim();
  if (text.length === 0) {
    return { kind: 'none' };
  }
  const linked = linkOutcome(text);
  if (linked) {
    return linked;
  }
  if (PATH.test(text)) {
    return { kind: 'do', step: stepFor(ActionId.OpenFolder, text, text) };
  }
  const lower = plain(text);
  const [head, ...tail] = lower.split(SPLITTERS);
  const follow = tail.join(' ');
  if (OPEN_VERBS.test(head) && !FOLDER_WORDS.test(head)) {
    const opened = projectOutcome(head, candidates, follow ? text.slice(text.toLowerCase().indexOf(follow)) : '');
    if (opened) {
      return opened;
    }
  }
  if (FIGMA_WORDS.test(lower)) {
    return { kind: 'do', step: stepFor(ActionId.BringFigma, '', 'Figma') };
  }
  if (PENPOT_WORDS.test(lower)) {
    return { kind: 'do', step: stepFor(ActionId.BringPenpot, '', 'Penpot') };
  }
  if (OPEN_VERBS.test(lower) && FOLDER_WORDS.test(lower)) {
    return { kind: 'do', step: stepFor(ActionId.OpenFolder, '', 'a folder') };
  }
  const named = NAMED.find(([pattern]) => pattern.test(lower));
  if (named) {
    return { kind: 'do', step: stepFor(named[1], '', named[2]) };
  }
  if (NEW_VERBS.test(lower) && !OPEN_VERBS.test(lower)) {
    return { kind: 'do', step: stepFor(ActionId.NewProduct, text, text) };
  }

  return queryWords(lower).length <= MAX_NAME_WORDS ? (projectOutcome(lower, candidates, '') ?? { kind: 'none' }) : { kind: 'none' };
};
