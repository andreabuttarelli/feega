import { Ask, type AccountReply, type PairingReply } from './protocol';
import { DEFAULT_BRANCH, loadSettings, saveSettings } from './settings';

const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const part = (id: string) => document.getElementById(id)!;
const say = (text: string) => (part('status').textContent = text);
const ask = <T>(request: object): Promise<T> => chrome.runtime.sendMessage(request);

async function currentOrigin(): Promise<{ origin: string; tabId: number }> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  return { origin: new URL(tab.url).origin, tabId: tab.id };
}

async function saveServer() {
  const settings = await loadSettings();
  await saveSettings({ ...settings, target: field('target').value.trim(), key: field('key').value.trim() });
}

async function showAccount() {
  const { email } = await ask<AccountReply>({ ask: Ask.Account });
  part('signed-in').hidden = !email;
  part('signed-out').hidden = Boolean(email);
  part('email').textContent = email ?? '';
}

async function signIn() {
  await saveServer();
  say('Waiting for sign-in…');
  const reply = await ask<{ ok: boolean; error?: string }>({ ask: Ask.SignIn });
  say(reply.ok ? '' : (reply.error ?? 'Sign-in failed'));
  await showAccount();
}

async function signOut() {
  await ask({ ask: Ask.SignOut });
  await showAccount();
}

async function start() {
  const { origin, tabId } = await currentOrigin();
  const repo = field('repo').value.trim();
  if (!repo) {
    say('Enter the repository');
    return;
  }
  await saveServer();
  const paired = await ask<{ ok: boolean; error?: string }>({ ask: Ask.Pair, origin, repo, branch: field('branch').value.trim() || DEFAULT_BRANCH });
  if (!paired.ok) {
    say(paired.error ?? 'Could not pair this site');
    return;
  }
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  window.close();
}

async function fill() {
  const { origin } = await currentOrigin();
  const settings = await loadSettings();
  part('origin').textContent = origin;
  field('target').value = settings.target;
  field('key').value = settings.key;
  await showAccount();
  const reply = await ask<PairingReply>({ ask: Ask.Pairing, origin });
  const pairing = reply.ok ? reply.pairing : null;
  field('repo').value = pairing?.repo ?? '';
  field('branch').value = pairing?.branch ?? DEFAULT_BRANCH;
}

part('start').addEventListener('click', start);
part('sign-in').addEventListener('click', signIn);
part('sign-out').addEventListener('click', signOut);
void fill();
