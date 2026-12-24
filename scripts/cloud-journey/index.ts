import { run } from './run';

const DEFAULT_TEMPLATE_LETTER = 'g';

process.exit(await run(process.env.JOURNEY_TEMPLATE ?? DEFAULT_TEMPLATE_LETTER));
