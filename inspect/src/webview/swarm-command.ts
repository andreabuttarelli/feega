import { CmdKind, type Cmd, type CmdReply } from '../swarm/command';
import { Screen } from './swarm-scenario';
import type { swarmDock } from './swarm-dock.svelte';

const HOME = '/';

export function runCmd(dock: ReturnType<typeof swarmDock>, cmd: Cmd): CmdReply {
  if (cmd.kind === CmdKind.Stop) {
    return dock.stop();
  }
  if (cmd.kind === CmdKind.Report) {
    return dock.report();
  }
  const rows = cmd.personas.map((one) => ({ goal: one.goal, screen: one.device ?? Screen.Desktop, name: one.name, start: one.start, mood: one.mood, brief: one.brief, seed: one.seed }));

  return dock.start(rows, dock.source?.routes[0] ?? HOME, cmd.pilot);
}
