const path = require('path');

const REAL_STATE = path.resolve(__dirname, '../src/app-state.tsx');
const DEMO_STATE = path.resolve(__dirname, 'demo-app-state.tsx');

module.exports = (config) => {
  const resolveRequest = config.resolver.resolveRequest;

  config.resolver.resolveRequest = (context, name, platform) => {
    const next = resolveRequest ? resolveRequest(context, name, platform) : context.resolveRequest(context, name, platform);

    return next.type === 'sourceFile' && next.filePath === REAL_STATE ? { type: 'sourceFile', filePath: DEMO_STATE } : next;
  };
  config.watchFolders = [...config.watchFolders, __dirname];

  return config;
};
