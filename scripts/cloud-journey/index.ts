import { run } from './run';
import { runImage } from './run-template';

process.exit(await run(runImage()));
