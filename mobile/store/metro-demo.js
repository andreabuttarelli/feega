const path = require('path');

const REAL_STATE = path.resolve(__dirname, '../src/app-state.tsx');
const DEMO_STATE = path.resolve(__dirname, 'demo-app-state.tsx');

const SWAPS = {
  [REAL_STATE]: DEMO_STATE,
  [path.resolve(__dirname, '../src/auth/apple.ts')]: path.resolve(__dirname, 'demo-apple.ts')
};

module.exports = (config) => {
  const resolveRequest = config.resolver.resolveRequest;

  config.resolver.resolveRequest = (context, name, platform) => {
    const next = resolveRequest ? resolveRequest(context, name, platform) : context.resolveRequest(context, name, platform);

    return next.type === 'sourceFile' && SWAPS[next.filePath] ? { type: 'sourceFile', filePath: SWAPS[next.filePath] } : next;
  };
  config.watchFolders = [...config.watchFolders, __dirname];

  return config;
};
