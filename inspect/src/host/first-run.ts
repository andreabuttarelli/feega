import { StartCause } from './start-cause';

export enum Recovery {
  None = 'none',
  PickApp = 'pick-app',
  PickScript = 'pick-script',
  Install = 'install'
}

export const NO_APP_MESSAGE = "No app found here. Run Feega in your app's folder (the one with package.json and a dev script).";

const DEPS_MESSAGE = "Dependencies aren't installed.";

type CauseRow = { recovery: Recovery; message: string };

const CAUSES: Partial<Record<StartCause, CauseRow>> = {
  [StartCause.NoPackage]: { recovery: Recovery.PickApp, message: NO_APP_MESSAGE },
  [StartCause.NoScript]: { recovery: Recovery.PickScript, message: 'No dev script found in package.json. Pick the script that starts your app.' },
  [StartCause.MissingDeps]: { recovery: Recovery.Install, message: DEPS_MESSAGE },
  [StartCause.MissingModule]: { recovery: Recovery.Install, message: DEPS_MESSAGE }
};

export const recoveryOf = (cause: StartCause | undefined): Recovery => (cause && CAUSES[cause]?.recovery) || Recovery.None;

export const friendlyReason = (cause: StartCause | undefined, raw: string): string => (cause && CAUSES[cause]?.message) || raw;

export const commandFor = (run: string[], script: string): string => [...run, script].join(' ');

export const scriptOfCommand = (command: string, scripts: string[]): string | null => scripts.find((script) => command.trim().endsWith(` ${script}`)) ?? null;
