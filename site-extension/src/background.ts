import { Ask, COMMIT_PATH, SOURCES_PATH, type CommitReply, type Request, type SourcesReply } from './protocol';
import { loadSettings } from './settings';

const NOT_PAIRED = 'This site is not paired with a repository. Open the extension popup.';
const UNREACHABLE = 'Cannot reach the Feega server';

type Target = { base: string; key: string; repo: string; branch: string };

async function targetFor(origin: string): Promise<Target | null> {
  const settings = await loadSettings();
  const pairing = settings.pairings[origin];

  return pairing ? { base: settings.target.replace(/\/$/, ''), key: settings.key, ...pairing } : null;
}

const headersOf = (key: string): Record<string, string> => ({ 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) });

async function send<T>(url: string, init: RequestInit): Promise<T | { ok: false; error: string }> {
  try {
    const response = await fetch(url, init);

    return await response.json();
  } catch {
    return { ok: false, error: UNREACHABLE };
  }
}

const sources = (target: Target): Promise<SourcesReply> => send(`${target.base}${SOURCES_PATH}?${new URLSearchParams({ repo: target.repo, branch: target.branch })}`, { headers: headersOf(target.key) });

const commit = (target: Target, edits: unknown): Promise<CommitReply> =>
  send(`${target.base}${COMMIT_PATH}`, { method: 'POST', headers: headersOf(target.key), body: JSON.stringify({ repo: target.repo, branch: target.branch, edits }) });

async function answer(request: Request, origin: string) {
  const target = await targetFor(origin);
  if (!target) {
    return { ok: false, error: NOT_PAIRED };
  }

  return request.ask === Ask.Sources ? sources(target) : commit(target, request.edits);
}

chrome.runtime.onMessage.addListener((request: Request, sender: { tab?: { url?: string } }, reply: (value: unknown) => void) => {
  answer(request, new URL(sender.tab?.url ?? 'about:blank').origin).then(reply);

  return true;
});
