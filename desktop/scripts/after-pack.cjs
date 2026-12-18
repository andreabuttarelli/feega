const { join } = require('node:path');
const { Arch } = require('builder-util');
const adHocSign = require('./ad-hoc-sign.cjs').default;

const SIGNED_ENV = 'CSC_IDENTITY_AUTO_DISCOVERY';

exports.default = async function afterPack(context) {
  const { stageFor } = await import('../../scripts/p2p-addon.mjs');
  const target = `${context.electronPlatformName}-${Arch[context.arch]}`;

  await stageFor({ target, dest: join(context.packager.getResourcesDir(context.appOutDir), 'npx') });
  if (process.env[SIGNED_ENV] !== 'true') {
    await adHocSign(context);
  }
};
