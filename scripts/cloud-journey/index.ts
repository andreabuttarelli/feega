import { run } from './run';
import { runTemplateLetter } from './run-template';

process.exit(await run(runTemplateLetter()));
