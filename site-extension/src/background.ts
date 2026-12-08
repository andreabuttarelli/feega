import { signIn, signOut, tokenOf, type AccountStore, type Account } from './auth';
import { Ask, COMMIT_PATH, PAIRINGS_PATH, SOURCES_PATH, type AccountReply, type CommitReply, type PairingReply, type Request, type SourcesReply } from './protocol';
import { loadSettings, saveSettings } from './settings';

const NOT_PAIRED = 'This site is not paired with a repository. Open the extension popup.';
const UNREACHABLE = 'Cannot reach the Feega server';
const SIGN_IN_FAILED = 'Sign-in did not complete';
const SESSION_EXPIRED = 'Your Feega session expired. Sign in again from the extension popup.';
const ACCOUNT_KEY = 'feega-account';
const MS_PER_SECOND = 1000;

const accountStore: AccountStore = {
  read: async () => (await chrome.storage.local.get(ACCOUNT_KEY))[ACCOUNT_KEY] ?? null,
  write: (account: Account) => chrome.storage.local.set({ [ACCOUNT_KEY]: account }),
  clear: () => chrome.storage.local.remove(ACCOUNT_KEY)
};


type Target = { base: string; key: string; repo: string; branch: string; origin: string };

const nowSeconds = () => Math.floor(Date.now() / MS_PER_SECOND);

async function headersOf(key: string): Promise<Record<string, string>> {
  const token = (await tokenOf(accountStore, nowSeconds())) ?? key;

  return { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) };
}

async function send<T>(url: string, init: RequestInit): Promise<T | { ok: false; error: string }> {
  try {
    const response = await fetch(url, init);
    const body = await response.json();

    return response.status === 401 ? { ok: false, error: SESSION_EXPIRED } : body;
  } catch {
    return { ok: false, error: UNREACHABLE };
  }
}

async function targetFor(origin: string): Promise<Target | null> {
  const settings = await loadSettings();
  const pairing = settings.pairings[origin];

  return pairing ? { base: settings.target.replace(/\/$/, ''), key: settings.key, origin, ...pairing } : null;
}

async function sources(target: Target): Promise<SourcesReply> {
  const query = new URLSearchParams({ repo: target.repo, branch: target.branch, origin: target.origin });

  return send(`${target.base}${SOURCES_PATH}?${query}`, { headers: await headersOf(target.key) });
}

async function commit(target: Target, edits: unknown): Promise<CommitReply> {
  return send(`${target.base}${COMMIT_PATH}`, { method: 'POST', headers: await headersOf(target.key), body: JSON.stringify({ repo: target.repo, branch: target.branch, origin: target.origin, edits }) });
}

async function pairingOf(origin: string): Promise<PairingReply> {
  const settings = await loadSettings();
  const reply = await send<{ ok: true; pairings: { origin: string; repo: string; branch: string }[] }>(`${settings.target.replace(/\/$/, '')}${PAIRINGS_PATH}`, { headers: await headersOf(settings.key) });
  const remote = 'pairings' in reply ? reply.pairings.find((pairing) => pairing.origin === origin) : null;
  const local = settings.pairings[origin] ?? null;

  return { ok: true, pairing: remote ? { repo: remote.repo, branch: remote.branch } : local };
}

async function pair(origin: string, repo: string, branch: string): Promise<{ ok: boolean; error?: string }> {
  const settings = await loadSettings();
  const reply = await send<{ ok: true }>(`${settings.target.replace(/\/$/, '')}${PAIRINGS_PATH}`, { method: 'PUT', headers: await headersOf(settings.key), body: JSON.stringify({ origin, repo, branch }) });
  if (!reply.ok) {
    return reply;
  }
  await saveSettings({ ...settings, pairings: { ...settings.pairings, [origin]: { repo, branch } } });

  return { ok: true };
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

async function onPage(request: Request, origin: string) {
  const target = await targetFor(origin);
  if (!target) {
    return { ok: false, error: NOT_PAIRED };
  }

  return request.ask === Ask.Sources ? sources(target) : commit(target, (request as { edits: unknown }).edits);
}

const ANSWERS: Partial<Record<Ask, (request: any) => Promise<unknown>>> = {
  [Ask.SignIn]: () => signInNow(),
  [Ask.SignOut]: async () => (await signOut(accountStore), { ok: true }),
  [Ask.Account]: () => accountNow(),
  [Ask.Pairing]: (request) => pairingOf(request.origin),
  [Ask.Pair]: (request) => pair(request.origin, request.repo, request.branch)
};

chrome.runtime.onMessage.addListener((request: Request, sender: { tab?: { url?: string } }, reply: (value: unknown) => void) => {
  const answer = ANSWERS[request.ask];
  const done = answer ? answer(request) : onPage(request, new URL(sender.tab?.url ?? 'about:blank').origin);
  done.then(reply);

  return true;
});
