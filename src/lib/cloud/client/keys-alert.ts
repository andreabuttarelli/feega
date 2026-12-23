export enum Alert {
  Blocking = 'blocking',
  Notice = 'notice',
  AskTeam = 'ask_team'
}

export type KeysApp = { state: string; reason: string | null; env: string[]; named: string[]; output: string; answer: number | null };

export type KeysInput = { app: KeysApp | null; canAct: boolean; asked: string[] };

export type KeysAlert = { kind: Alert; names: string[]; stopping: string[]; title: string; message: string };

const MISSING_WORDS = /undefined|not configured|not set|missing|required|non configurata|non impostata|mancante/i;
const VARIABLE = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g;
const TEAM_MESSAGE = "The team needs to add this site's keys.";
const TITLE = 'this site needs its keys';
const LEAD = 'They live in a file called .env, next to your code.';
const SERVER_ERROR = 500;
const OUTPUT_LINE_BREAK = '|';

const unique = (names: string[]): string[] => [...new Set(names)];

const namesIn = (text: string): string[] => unique(text.split(OUTPUT_LINE_BREAK).flatMap((line) => (MISSING_WORDS.test(line) ? (line.match(VARIABLE) ?? []) : [])));

const broken = (app: KeysApp): boolean => app.state === 'down' || (app.answer ?? 0) >= SERVER_ERROR;

function stoppingNames(app: KeysApp): string[] {
  if (!broken(app)) {
    return [];
  }

  const crashed = app.state === 'down' ? namesIn(app.reason ?? '') : [];

  return unique([...crashed, ...namesIn(app.output), ...(app.state === 'down' ? app.named : [])]);
}

export function keysAlertOf({ app, canAct, asked }: KeysInput): KeysAlert | null {
  if (!app || app.state === 'starting') {
    return null;
  }

  const stopping = stoppingNames(app);
  const names = unique([...stopping, ...app.env]);
  const unasked = names.filter((name) => !asked.includes(name));
  if (stopping.length > 0) {
    return { kind: canAct ? Alert.Blocking : Alert.AskTeam, names, stopping, title: TITLE, message: canAct ? LEAD : TEAM_MESSAGE };
  }
  if (!canAct || app.state !== 'up' || unasked.length === 0) {
    return null;
  }

  return { kind: Alert.Notice, names: unasked, stopping, title: TITLE, message: LEAD };
}
