import { readFileSync } from 'node:fs';
import { openAcpAgent } from '../../ai/acp-session';
import { systemKeeper } from '../../awake/system-keeper';
import { filesOf } from './run-files';
import { Exit, LINGER_AFTER_END_MS, runSupervisor } from './supervisor';
import type { SupervisorSpec } from './wire';

const ARGS_FROM = 2;

const [dir, chat] = process.argv.slice(ARGS_FROM);
const files = filesOf(dir!, chat!);
const spec = JSON.parse(readFileSync(files.spec, 'utf8')) as SupervisorSpec;

runSupervisor({ files, spec, open: openAcpAgent, now: Date.now, lingerMs: LINGER_AFTER_END_MS, awake: systemKeeper({ settings: () => ({ keepAwake: spec.keepAwake !== false, reachable: false }), phonePaired: () => false }) }).then(
  (supervisor) => {
    const stop = () => void supervisor.stop();
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
    void supervisor.closed.then((exit) => process.exit(exit === Exit.Failed ? 1 : 0));
  },
  () => process.exit(1)
);
