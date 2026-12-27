require('./home.js');
const { delimiter, join } = require('node:path');

const DESK_ENV = 'FEEGA_DESK';
const STAND_IN = join(globalThis.feegaHome, 'bin');
const data = process.env[DESK_ENV];

if (data) {
  delete process.env[DESK_ENV];
  require('./desk.ts').serve(data);
} else {
  process.env.PATH = [process.env.PATH, STAND_IN].filter(Boolean).join(delimiter);
  process.execPath = join(STAND_IN, 'node');
  process.env.FEEGA_DICTATION_APP ||= join(globalThis.feegaHome, '..', 'dictation', 'Feega Dictation.app');
  require('./engine-memory.ts').noteHeavyHeap();
  require('../../../npx/src/cli.ts');
}
