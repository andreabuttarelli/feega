import { CloudError, CloudFailure, type CloudApi } from '../../inspect/src/host/cloud-api';
import { fileVars } from '../../inspect/src/host/data/env-file';
import { execGit, repoOf } from '../../inspect/src/host/review-link';
import { runKeysSend, type Api, type Options } from './keys-send';
import { askLine, interactive } from './terminal';

type Cloud = Pick<CloudApi, 'keysOpen' | 'keysSend'>;

const NOT_SIGNED_IN = 'Not signed in. Run npx feega sign-in first.';
const UNREACHABLE = 'Could not reach Feega.';
const YES = /^y(es)?$/i;

const REASONS: Record<string, string> = {
  invalid_code: 'This code has expired or is not valid. Open the keys dialog for a new one.',
  code_used: 'This code was already used. Open the keys dialog for a new one.',
  wrong_project: 'This folder is not the project the code is for. Run the command in the folder of that project.',
  view_only: 'Only owners and admins of the team can send keys.',
  unknown_key: 'The code was not made for one of these keys.'
};

function reasonOf(error: unknown): string {
  if (!(error instanceof CloudError)) {
    return UNREACHABLE;
  }

  return error.failure === CloudFailure.NotSignedIn ? NOT_SIGNED_IN : (REASONS[error.message] ?? error.message);
}

async function answer<T extends object>(call: () => Promise<T>): Promise<({ ok: true } & T) | { ok: false; reason: string }> {
  try {
    return { ok: true, ...(await call()) };
  } catch (error) {
    return { ok: false, reason: reasonOf(error) };
  }
}

export const keysApiOf = (cloud: Cloud): Api => ({
  open: (code, repo) => answer(() => cloud.keysOpen(code, repo)),
  send: (code, repo, vars) => answer(() => cloud.keysSend(code, repo, vars))
});

type Deps = { cloud: Cloud; dir: string; say: (line: string) => void };

export function keysSend(options: Options, { cloud, dir, say }: Deps): Promise<number> {
  return runKeysSend(options, {
    vars: () => fileVars(dir),
    repo: async () => repoOf(await execGit(['remote', 'get-url', 'origin'], dir).catch(() => '')),
    api: keysApiOf(cloud),
    interactive: interactive(),
    confirm: async (names) => YES.test((await askLine(`Send ${names.join(', ')}? [y/N] `)).trim()),
    say
  });
}
