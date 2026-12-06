import { CLOUD_API } from './api-paths';
import { anonymised } from '../../../../inspect/src/error-hint';

type Memory = Pick<Storage, 'getItem' | 'setItem'>;

type AccessRepo = { name: string; private: boolean; branch: string };

type Fields = Record<string, string | boolean>;

type Deps = { fetch: typeof fetch; version: string; storage: Memory; width: number; doNotTrack: boolean; newId: () => string };

const TELEMETRY_URL = '/api/v1/telemetry';
const WEB = 'web';
const INSTALL_KEY = 'feega-cloud-install';
const DEVICE_KEY = 'feega-cloud-device';
const OPT_OUT_KEY = 'feega-telemetry';
const OPT_OUT = '0';
const DASHES = /-/g;

const VIEWPORT_STEPS: [number, string][] = [
  [640, '<640'],
  [1024, '<1024'],
  [1440, '<1440']
];

export const viewportBucket = (width: number): string => VIEWPORT_STEPS.find(([limit]) => width < limit)?.[1] ?? '1440+';

function remembered(storage: Memory, key: string, newId: () => string): string {
  try {
    const stored = storage.getItem(key);
    if (stored) {
      return stored;
    }
    const created = newId();
    storage.setItem(key, created);

    return created;
  } catch {
    return newId();
  }
}

function optedOut(storage: Memory, doNotTrack: boolean): boolean {
  try {
    return doNotTrack || storage.getItem(OPT_OUT_KEY) === OPT_OUT;
  } catch {
    return doNotTrack;
  }
}

async function accessOf(request: typeof fetch): Promise<AccessRepo[] | null> {
  try {
    const response = await request(CLOUD_API.access);
    if (!response.ok) {
      return null;
    }

    return ((await response.json()) as { repos: AccessRepo[] }).repos;
  } catch {
    return null;
  }
}

function repoFieldsOf(repos: AccessRepo[] | null, name: string): Fields {
  const own = repos?.find((repo) => repo.name.toLowerCase() === name.toLowerCase());
  if (!own) {
    return { repo_host: 'github' };
  }

  return { repo_host: 'github', repo_name: own.name, repo_visibility: own.private ? 'private' : 'public', repo_default_branch: own.branch };
}

type Failure = { kind: string; step: string; message: string };

export const cloudUsage = ({ fetch: request, version, storage, width, doNotTrack, newId }: Deps) => {
  const baseOf = (signedIn: boolean) => ({
    install_id: remembered(storage, INSTALL_KEY, newId),
    session_id: newId(),
    ext_version: version,
    editor: 'other',
    os: WEB,
    arch: WEB,
    device: WEB,
    device_id: remembered(storage, DEVICE_KEY, newId).replace(DASHES, ''),
    signed_in: signedIn
  });

  async function send(events: Record<string, unknown>[]): Promise<void> {
    try {
      await request(TELEMETRY_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ events }) });
    } catch {
      return;
    }
  }

  return {
    async opened(repo: string): Promise<void> {
      if (optedOut(storage, doNotTrack)) {
        return;
      }

      const repos = await accessOf(request);
      const base = baseOf(repos !== null);
      await send([
        { ...base, event: 'opened', viewport_bucket: viewportBucket(width) },
        { ...base, event: 'project_detected', ...repoFieldsOf(repos, repo) }
      ]);
    },

    async failed({ kind, step, message }: Failure): Promise<void> {
      if (optedOut(storage, doNotTrack)) {
        return;
      }

      await send([{ ...baseOf(false), event: 'error_webview', area: 'cloud', error_class: kind, action: step, error_hint: anonymised(`${step}: ${message}`) }]);
    }
  };
};
