import { DASHBOARD_PATH } from '$lib/app-routes';
import { HOME_PATH } from '$lib/home-path';

export enum ErrorAction {
  Link = 'link',
  Retry = 'retry'
}

export type ErrorButton = { action: ErrorAction; label: string; href?: string };

export type ErrorView = { title: string; body: string; actions: ErrorButton[] };

enum Step {
  App,
  Home,
  SignIn,
  Retry,
  Support
}

type Row = { title: string; body: string; member: Step[]; guest: Step[] };

const LOGIN_PATH = '/login';
const SUPPORT_EMAIL = 'support@feega.app';
const SERVER_ERROR_FROM = 500;
const ERROR_ID_LENGTH = 8;
const ERROR_ID = new RegExp(`^[a-z0-9]{${ERROR_ID_LENGTH}}$`);

const STEPS: Record<Step, ErrorButton> = {
  [Step.App]: { action: ErrorAction.Link, label: 'back to the app', href: DASHBOARD_PATH },
  [Step.Home]: { action: ErrorAction.Link, label: 'back home', href: HOME_PATH },
  [Step.SignIn]: { action: ErrorAction.Link, label: 'sign in', href: LOGIN_PATH },
  [Step.Retry]: { action: ErrorAction.Retry, label: 'try again' },
  [Step.Support]: { action: ErrorAction.Link, label: SUPPORT_EMAIL, href: `mailto:${SUPPORT_EMAIL}` }
};

const BACK: Pick<Row, 'member' | 'guest'> = { member: [Step.App], guest: [Step.Home] };
const RETRY: Pick<Row, 'member' | 'guest'> = { member: [Step.Retry, Step.Support], guest: [Step.Retry, Step.Support] };

const ROWS: Record<number, Row> = {
  404: { title: 'page not found', body: 'The link is wrong or the page moved. Your work is still where you left it.', ...BACK },
  401: { title: 'sign in to continue', body: 'This page needs a Feega account. Sign in and you land right back here.', member: [Step.App], guest: [Step.SignIn] },
  403: { title: 'no access', body: 'This belongs to another account, or your session expired.', member: [Step.App, Step.Support], guest: [Step.SignIn] },
  410: { title: 'this page is gone', body: 'It was removed on purpose and will not come back.', ...BACK },
  500: { title: 'something broke', body: 'The fault is on our side, not yours. Try again in a moment.', ...RETRY },
  503: { title: 'down for a moment', body: 'Feega is busy or restarting. It usually clears within a minute.', ...RETRY }
};

const FALLBACK_CLIENT: Row = { title: 'something went wrong', body: 'The page could not be shown. Head back and try something else.', member: [Step.App, Step.Support], guest: [Step.Home, Step.Support] };
const FALLBACK_SERVER: Row = { title: 'something broke', body: 'The fault is on our side, not yours. Try again in a moment.', ...RETRY };

function rowFor(status: number): Row {
  if (ROWS[status]) {
    return ROWS[status];
  }
  return status >= SERVER_ERROR_FROM ? FALLBACK_SERVER : FALLBACK_CLIENT;
}

export function errorView(status: number, loggedIn: boolean): ErrorView {
  const row = rowFor(status);
  const steps = loggedIn ? row.member : row.guest;
  return { title: row.title, body: row.body, actions: steps.map((step) => STEPS[step]) };
}

export function newErrorId(): string {
  return crypto.randomUUID().replaceAll('-', '').slice(0, ERROR_ID_LENGTH);
}

export function errorId(status: number, candidate: unknown): string | undefined {
  if (status < SERVER_ERROR_FROM || typeof candidate !== 'string') {
    return undefined;
  }
  return ERROR_ID.test(candidate) ? candidate : undefined;
}
