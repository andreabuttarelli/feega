import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { acceptDeepLink, linkOfArgv, openRequestOf } from '../../../desktop/src/main/deep-link';
import { launchCandidates } from '../../../desktop/src/main/first-launch';
import type { LocalRecent } from '../../../desktop/src/main/home-projects';
import { repoOfDir } from '../../../desktop/src/main/local-repo';
import { OpenStep, requestStep } from '../../../desktop/src/main/open-plan';
import { Retry, retries } from '../../../desktop/src/main/retries';
import type { Recent } from '../../../desktop/src/main/store';
import { diagnosticsLog, logDir } from '../../../desktop/src/main/trace-log';
import { proposalTargetOf } from '../../../inspect/src/host/wake/proposal-link';

const LOG_DIR_ENV = 'FEEGA_LOG_DIR';

export const lifelog = (dir: string = process.env[LOG_DIR_ENV] ?? logDir()) => diagnosticsLog(dir);

export const repoRecents = (recents: Recent[]): LocalRecent[] => recents.map(({ dir, at }) => ({ dir, at, name: dir, framework: '', repo: repoOfDir(dir) }));

const isFolder = (path: string) => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

export type LifecyclePorts = {
  open: (dir: string) => void;
  focus: () => void;
  say: (why: string) => void;
  recents: () => LocalRecent[];
  clone?: (repo: string) => void;
};

export function lifecycle({ open, focus, say, recents, clone }: LifecyclePorts) {
  const crashes = new Map<string, () => Retry>();

  const show = (dir: string) => {
    focus();
    open(dir);
  };

  const link = (url: string) => {
    const proposal = proposalTargetOf(url);
    if (proposal) {
      show(proposal.dir);
      return;
    }
    const asked = openRequestOf(url);
    if (!asked) {
      acceptDeepLink(url) && focus();
      return;
    }
    const plan = requestStep(recents(), asked.repo);
    if (plan.step === OpenStep.OpenDir) {
      show(plan.dir);
      return;
    }
    focus();
    if (clone) {
      clone(asked.repo);
      return;
    }
    say(`${asked.repo} is not on this computer. Clone it, then open the folder.`);
  };

  const launched = (argv: string[], cwd: string) => {
    const url = linkOfArgv(argv);
    if (url) {
      link(url);
      return;
    }
    const given = launchCandidates({ argv, cwd, packaged: true, nowhere: [cwd] }).map((path) => resolve(path));
    const dir = given.find(isFolder);
    dir && open(dir);
  };

  const crashed = (label: string) => {
    const retry = crashes.get(label) ?? retries();
    crashes.set(label, retry);

    return retry();
  };

  return { link, launched, crashed };
}
