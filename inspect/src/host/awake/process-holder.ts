import { spawn, type ChildProcess } from 'node:child_process';
import { holdCommand } from './hold-command';
import type { Hold } from './hold-policy';
import type { Holder } from './keeper';

export type Spawn = (file: string, args: string[]) => Pick<ChildProcess, 'kill' | 'on' | 'unref'>;

export type ProcessHolderPorts = { platform: string; pid: number; spawn: Spawn; failed?: (why: string) => void };

const NOTHING = () => undefined;

export const realSpawn: Spawn = (file, args) => spawn(file, args, { stdio: 'ignore', windowsHide: true });

export const processHolder = ({ platform, pid, spawn: start, failed }: ProcessHolderPorts): Holder => ({
  hold: (_why: Hold) => {
    const command = holdCommand(platform, pid);
    if (!command) {
      failed?.(`Keeping the computer awake is not supported on ${platform}.`);
      return NOTHING;
    }

    const child = start(command.file, command.args);
    child.on('error', () => failed?.(`Feega could not run ${command.file}, so it cannot keep this computer awake.`));
    child.unref();

    return () => void child.kill();
  }
});
