import { signIn, signOut, tokenOf, type AccountStore, type Account } from './auth';
import { Ask, COMMIT_PATH, PAGES_PATH, SITES_PATH, SOURCES_PATH, type AccountReply, type Request } from './protocol';
import { loadSettings } from './settings';

const UNREACHABLE = 'Cannot reach the Feega server';
const SIGN_IN_FAILED = 'Sign-in did not complete';
const SESSION_EXPIRED = 'Your Feega session expired. Sign in again from the side panel.';
const ACCOUNT_KEY = 'feega-account';
const MS_PER_SECOND = 1000;

const accountStore: AccountStore = {
  read: async () => (await chrome.storage.local.get(ACCOUNT_KEY))[ACCOUNT_KEY] ?? null,
  write: (account: Account) => chrome.storage.local.set({ [ACCOUNT_KEY]: account }),
  clear: () => chrome.storage.local.remove(ACCOUNT_KEY)
};

const nowSeconds = () => Math.floor(Date.now() / MS_PER_SECOND);

async function call(path: string, query: Record<string, string> = {}, init: RequestInit = {}) {
  const settings = await loadSettings();
  const token = (await tokenOf(accountStore, nowSeconds())) ?? settings.key;
  const headers = { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) };
  const search = new URLSearchParams(query).toString();
  try {
    const response = await fetch(`${settings.target.replace(/\/$/, '')}${path}${search ? `?${search}` : ''}`, { ...init, headers });
    const body = await response.json();

    return response.status === 401 ? { ok: false, error: SESSION_EXPIRED } : body;
  } catch {
    return { ok: false, error: UNREACHABLE };
  }
}

async function signInNow(): Promise<AccountReply | { ok: false; error: string }> {
  const settings = await loadSettings();
  const account = await signIn({
    target: settings.target.replace(/\/$/, ''),
    extensionId: chrome.runtime.id,
    store: accountStore,
    now: nowSeconds,
    send: fetch,
    launch: (url) => chrome.identity.launchWebAuthFlow({ url, interactive: true }).catch(() => undefined)
  });

  return account ? { ok: true, email: account.email } : { ok: false, error: SIGN_IN_FAILED };
}

async function accountNow(): Promise<AccountReply> {
  const account = await accountStore.read();

  return { ok: true, email: account && account.expiresAt > nowSeconds() ? account.email : null };
}

const ANSWERS: Partial<Record<Ask, (request: any) => Promise<unknown>>> = {
  [Ask.SignIn]: () => signInNow(),
  [Ask.SignOut]: async () => (await signOut(accountStore), { ok: true }),
  [Ask.Account]: () => accountNow(),
  [Ask.Sites]: () => call(SITES_PATH),
  [Ask.Pages]: (request) => call(PAGES_PATH, { origin: request.origin }),
  [Ask.Sources]: (request) => call(SOURCES_PATH, { origin: request.origin }),
  [Ask.Commit]: (request) => call(COMMIT_PATH, {}, { method: 'POST', body: JSON.stringify({ origin: request.origin, edits: request.edits }) })
};

chrome.runtime.onMessage.addListener((request: Request, _sender: unknown, reply: (value: unknown) => void) => {
  const answer = ANSWERS[request.ask];
  if (!answer) {
    return false;
  }
  void answer(request).then(reply);

  return true;
});

chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true });
