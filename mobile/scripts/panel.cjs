const { execFileSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');

const PANEL = path.join(__dirname, '../assets/panel/panel.html');
const BUILDER = path.join(__dirname, 'build-panel.mjs');

const assertPanel = (file = PANEL) => {
  if (!existsSync(file)) {
    throw new Error(`The chat panel of the app is missing: ${file}. Run "npm run panel" in mobile.`);
  }
};

const makePanel = () => {
  execFileSync(process.execPath, [BUILDER], { stdio: 'inherit' });
  assertPanel();
};

module.exports = { assertPanel, makePanel };
