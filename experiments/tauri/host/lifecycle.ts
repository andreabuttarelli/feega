import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { acceptDeepLink, linkOfArgv, openRequestOf } from '../../../desktop/src/main/deep-link';
import { launchCandidates } from '../../../desktop/src/main/first-launch';
import type { LocalRecent } from '../../../desktop/src/main/home-projects';
import { OpenStep, requestStep } from '../../../desktop/src/main/open-plan';
import { Retry, retries } from '../../../desktop/src/main/retries';
import type { Recent } from '../../../desktop/src/main/store';
import { diagnosticsLog, logDir } from '../../../desktop/src/main/trace-log';
import { NOT_OPENED_HERE, knownProposal, proposalTargetOf } from '../../../inspect/src/host/wake/proposal-link';
import { repoOfFolder } from './folder-repos';

const LOG_DIR_ENV = 'FEEGA_LOG_DIR';
const SILENT_FOLDER_MS = 2000;

export const lifelog = (dir: string = process.env[LOG_DIR_ENV] ?? logDir()) => diagnosticsLog(dir);

const silent = () => new Promise<null>((done) => setTimeout(done, SILENT_FOLDER_MS, null).unref());

export const repoRecents = (recents: Recent[]): Promise<LocalRecent[]> =>
  Promise.all(recents.map(async ({ dir, at }) => ({ dir, at, name: dir, framework: '', repo: await Promise.race([repoOfFolder(dir), silent()]) })));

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
  recents: () => Promise<LocalRecent[]>;
  clone?: (repo: string) => void;
};

export function lifecycle({ open, focus, say, recents, clone }: LifecyclePorts) {
  const crashes = new Map<string, () => Retry>();

  const show = (dir: string) => {
    focus();
    open(dir);
  };

  const link = async (url: string) => {
    const proposal = proposalTargetOf(url);
    if (proposal) {
      const dir = knownProposal(proposal, (await recents()).map((one) => one.dir));
      if (dir) {
        show(dir);
        return;
      }
      focus();
      say(NOT_OPENED_HERE);
      return;
    }
    const asked = openRequestOf(url);
    if (!asked) {
      acceptDeepLink(url) && focus();
      return;
    }
    const plan = requestStep(await recents(), asked.repo);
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
      void link(url);
      return;
    }
    const given = launchCandidates({ argv, cwd, packaged: true }).map((path) => resolve(path));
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
