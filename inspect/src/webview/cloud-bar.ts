const STATUS_PATH = '/api/cloud/sandbox/status';
const SAVE_PATH = '/api/cloud/sandbox/save';
const COPY_PATH = '/api/cloud/sandbox/copy';
const CONNECT_PATH = '/api/cloud/github';
const INSTALLATIONS_FALLBACK = 'https://github.com/settings/installations';

export type BarAction = 'connect' | 'allow' | 'retry' | 'download';
export type Bar = { kind: 'bar'; text: string; button: { label: string; action: BarAction } | null; extra: { label: string; action: BarAction } | null } | { kind: 'saved'; text: string; href: string | null };
export type CloudStatus = { bar: Bar | null; saved: { allowUrl: string | null } | null };

export async function barOf(project: string, send: typeof fetch = fetch): Promise<CloudStatus | null> {
  try {
    const response = await send(`${STATUS_PATH}?project=${encodeURIComponent(project)}`);

    return response.ok ? ((await response.json()) as CloudStatus) : null;
  } catch {
    return null;
  }
}

const post = (send: typeof fetch, path: string, project: string) => send(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project }) });

export type Go = { open: (url: string) => void; here: string };

export async function act(action: BarAction, project: string, status: CloudStatus, go: Go, send: typeof fetch = fetch): Promise<void> {
  if (action === 'connect') {
    go.open(`${CONNECT_PATH}?next=${encodeURIComponent(go.here)}`);
    return;
  }
  if (action === 'allow') {
    go.open(status.saved?.allowUrl ?? INSTALLATIONS_FALLBACK);
    return;
  }
  if (action === 'retry') {
    await post(send, SAVE_PATH, project);
    return;
  }

  const reply = (await (await post(send, COPY_PATH, project)).json().catch(() => null)) as { url?: string } | null;
  if (reply?.url) {
    go.open(reply.url);
  }
}
