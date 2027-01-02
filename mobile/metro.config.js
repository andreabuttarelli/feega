const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const { checkReleaseEnv } = require('./scripts/release-env.cjs');

checkReleaseEnv(process.argv, process.env);

const config = getDefaultConfig(__dirname);

config.watchFolders = [...config.watchFolders, path.resolve(__dirname, '../packages/swipe-model'), path.resolve(__dirname, '../packages/faces'), path.resolve(__dirname, '../packages/chat-mirror'), path.resolve(__dirname, '../packages/desktop-ui'), path.resolve(__dirname, '../packages/app-bridge'), path.resolve(__dirname, '../packages/pixel-art'), path.resolve(__dirname, '../packages/pixel-wave'), path.resolve(__dirname, '../packages/share-protocol'), path.resolve(__dirname, '../packages/project-tint'), path.resolve(__dirname, '../packages/opening-progress'), path.resolve(__dirname, '../packages/cloud-limit'), path.resolve(__dirname, '../packages/direct-answer')];
config.resolver.assetExts = [...config.resolver.assetExts, 'html'];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];

module.exports = process.env.FEEGA_STORE_SHOTS ? require('./store/metro-demo')(config) : config;
