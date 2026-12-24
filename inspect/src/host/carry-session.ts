import { createHash } from 'node:crypto';
import { hostname } from 'node:os';
import { join } from 'node:path';
import type { Notice } from '../../../packages/carry-on/src/answer';
import { Consent, FIRST_TIME_SENTENCE, Repo, fileConsent } from '../../../packages/carry-on/src/consent';
import type { Keep } from '../../../packages/carry-on/src/bring-in';
import { carryHost, type Brought, type CarryApi, type OfferView } from '../../../packages/carry-on/src/host';
import { watchWork } from '../../../packages/carry-on/src/watch';
import type { Git } from './review-link';

export type CarryView = { consent: Consent; ask: string | null; offer: OfferView | null; brought: Brought | null; notice: Notice | null };

export type CarrySessionDeps = {
  api: CarryApi | undefined;
  enabled: () => boolean;
  launcher: string;
  workspace: () => string;
  projectId: () => string | null;
  git: Git;
  post: (view: CarryView) => void;
  nowMs?: () => number;
};

export const WORKER_FILE = 'carry-worker.mjs';

const CHECK_MS = 60_000;
const PLACE_CHARS = 16;
const NONE: CarryView = { consent: Consent.Unasked, ask: null, offer: null, brought: null, notice: null };

const placeOf = (workspace: string): string => createHash('sha1').update(`${hostname()}:${workspace}`).digest('hex').slice(0, PLACE_CHARS);

export function carrySession(deps: CarrySessionDeps) {
  let host: ReturnType<typeof carryHost> | null = null;
  let watching: { dispose: () => void } | null = null;
  let beat: ReturnType<typeof setInterval> | null = null;
  let view: CarryView = NONE;
  let putOff = false;

  const show = (): void => deps.post(view);

  const change = (next: Partial<CarryView>): void => {
    view = { ...view, ...next };
    show();
  };

  async function open(): Promise<ReturnType<typeof carryHost> | null> {
    if (host) {
      return host;
    }
    if (!deps.api || !deps.enabled()) {
      return null;
    }

    const cwd = deps.workspace();
    const gitDir = (await deps.git(['rev-parse', '--absolute-git-dir'], cwd).catch(() => '')).trim();
    if (!gitDir) {
      return null;
    }

    host = carryHost({
      cwd,
      gitDir,
      launch: [process.execPath, join(deps.launcher, WORKER_FILE)],
      place: placeOf(cwd),
      project: deps.projectId,
      api: deps.api,
      consent: fileConsent(gitDir),
      enabled: deps.enabled,
      told: (notice) => change({ notice }),
      setTimer: (fn, ms) => {
        const timer = setTimeout(fn, ms);
        timer.unref?.();

        return timer;
      },
      clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
      nowMs: deps.nowMs ?? Date.now
    });
    watching = watchWork(cwd, host.changed);

    return host;
  }

  async function look(): Promise<void> {
    const opened = await open();
    if (!opened) {
      return;
    }

    opened.start();
    const consent = opened.consent.read();
    const asked = consent === Consent.Unasked && deps.projectId() !== null && !putOff;
    change({ consent, ask: asked ? FIRST_TIME_SENTENCE[Repo.Unknown] : null });
    if (!view.offer && !view.brought) {
      change({ offer: await opened.check() });
    }
  }

  function start(): void {
    if (beat) {
      return;
    }

    beat = setInterval(() => void look().catch(() => undefined), CHECK_MS);
    beat.unref?.();
    void look().catch(() => undefined);
  }

  function stop(): void {
    if (beat) {
      clearInterval(beat);
    }
    beat = null;
    watching?.dispose();
    watching = null;
    host?.stop();
    host = null;
  }

  async function answer(consent: Consent): Promise<void> {
    const opened = await open();
    opened?.consent.write(consent);
    change({ consent, ask: null });
    opened?.changed();
  }

  async function bring(): Promise<void> {
    const brought = await host?.bring();
    change({ offer: null, brought: brought ?? null });
  }

  function later(): void {
    host?.later();
    change({ offer: null });
  }

  async function undo(): Promise<void> {
    await host?.undo();
    change({ brought: null });
  }

  async function keep(path: string, copy: string, which: Keep): Promise<void> {
    await host?.keep(path, copy, which);
    const brought = view.brought;
    change({ brought: brought && { ...brought, clashes: brought.clashes.filter((clash) => clash.path !== path) } });
  }

  function dismiss(): void {
    putOff = putOff || view.ask !== null;
    change({ ask: null, brought: null, notice: null });
  }

  async function settingsChanged(): Promise<void> {
    if (!deps.enabled()) {
      stop();
      view = NONE;
      show();

      return;
    }

    start();
  }

  return { start, stop, show, look, answer, bring, later, keep, undo, dismiss, settingsChanged };
}
