require('./home.js');
const { delimiter, join } = require('node:path');

const STAND_IN = join(globalThis.feegaHome, 'bin');

process.env.PATH = [process.env.PATH, STAND_IN].filter(Boolean).join(delimiter);
process.execPath = join(STAND_IN, 'node');
process.env.FEEGA_DICTATION_APP ||= join(globalThis.feegaHome, '..', 'dictation', 'Feega Dictation.app');
require('../../../npx/src/cli.ts');
