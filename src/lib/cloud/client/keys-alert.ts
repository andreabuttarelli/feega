export enum Alert {
  Blocking = 'blocking',
  Notice = 'notice',
  AskTeam = 'ask_team'
}

export type KeysApp = { state: string; reason: string | null; env: string[]; named: string[]; output: string };

export type KeysInput = { app: KeysApp | null; canAct: boolean; dismissed: boolean };

export type KeysAlert = { kind: Alert; names: string[]; stopping: string[]; title: string; message: string };

const MISSING_WORDS = /undefined|not configured|not set|missing|required|non configurata|non impostata|mancante/i;
const VARIABLE = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g;
const TEAM_MESSAGE = "The team needs to add this site's keys.";
const TITLE = 'This site needs its keys';
const LEAD = "They're in a file called .env. Drop it here and Feega does the rest.";

const namesIn = (text: string): string[] => (MISSING_WORDS.test(text) ? [...new Set(text.match(VARIABLE) ?? [])] : []);

const unique = (names: string[]): string[] => [...new Set(names)];

function blockingNames(app: KeysApp): string[] {
  const crashed = app.state === 'down' ? namesIn(app.reason ?? '') : [];

  return unique([...crashed, ...namesIn(app.output), ...app.named]);
}

const looksMissing = (app: KeysApp): boolean => app.state === 'down' || app.state === 'up' ? MISSING_WORDS.test(`${app.state === 'down' ? (app.reason ?? '') : ''} ${app.output}`) : false;

export function keysAlertOf({ app, canAct, dismissed }: KeysInput): KeysAlert | null {
  if (!app || app.state === 'starting') {
    return null;
  }

  const first = blockingNames(app);
  const blocking = first.length > 0 && looksMissing(app);
  const names = unique([...first, ...app.env]);
  const stopping = blocking ? first : [];
  if (!blocking && (app.state !== 'up' || app.env.length === 0)) {
    return null;
  }
  if (!canAct) {
    return { kind: Alert.AskTeam, names, stopping, title: TITLE, message: TEAM_MESSAGE };
  }
  if (blocking) {
    return { kind: Alert.Blocking, names, stopping, title: TITLE, message: LEAD };
  }

  return dismissed ? null : { kind: Alert.Notice, names, stopping, title: TITLE, message: LEAD };
}
