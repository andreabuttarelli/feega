const { AndroidConfig, withAndroidManifest } = require('@expo/config-plugins');

const UPDATE_URL_ENV = 'EXPO_PUBLIC_ANDROID_UPDATE_URL';
const VERSION_CODE_ENV = 'FEEGA_ANDROID_VERSION_CODE';
const WAIT_SECONDS_ENV = 'FEEGA_ANDROID_UPDATE_WAIT_SECONDS';

const UPDATE_PERMISSIONS = [
  'android.permission.REQUEST_INSTALL_PACKAGES',
  'android.permission.UPDATE_PACKAGES_WITHOUT_USER_ACTION'
];

const WAIT_META_NAME = 'app.feega.update.WAIT_SECONDS';
const POSITIVE_INT = /^[1-9]\d*$/;
const MAX_VERSION_CODE = 2147483647;

function parsePosInt(env, name, max) {
  const raw = env[name];
  if (raw === undefined || raw === '') {
    return null;
  }

  if (!POSITIVE_INT.test(raw)) {
    throw new Error(`${name} must be a positive integer, got "${raw}"`);
  }

  const value = Number(raw);
  if (!Number.isSafeInteger(value) || (max !== undefined && value > max)) {
    throw new Error(`${name} is out of range, got "${raw}"`);
  }

  return value;
}

function readVersionCode(env) {
  return parsePosInt(env, VERSION_CODE_ENV, MAX_VERSION_CODE);
}

function readWaitSeconds(env) {
  return parsePosInt(env, WAIT_SECONDS_ENV, undefined);
}

function hasUpdateUrl(env) {
  const raw = env[UPDATE_URL_ENV];

  return typeof raw === 'string' && raw.trim().length > 0;
}

function addPermission(manifest, name) {
  const root = manifest.manifest;
  if (!Array.isArray(root['uses-permission'])) {
    root['uses-permission'] = [];
  }

  const list = root['uses-permission'];
  const exists = list.some((entry) => entry.$?.['android:name'] === name);
  if (!exists) {
    list.push({ $: { 'android:name': name } });
  }
}

function setMetaData(application, name, value) {
  if (!Array.isArray(application['meta-data'])) {
    application['meta-data'] = [];
  }

  const list = application['meta-data'];
  const found = list.find((entry) => entry.$?.['android:name'] === name);
  if (found) {
    found.$['android:value'] = value;
    return;
  }

  list.push({ $: { 'android:name': name, 'android:value': value } });
}

function applyVersionCode(config, env) {
  const code = readVersionCode(env);
  if (code === null) {
    return config;
  }

  return {
    ...config,
    android: {
      ...config.android,
      versionCode: code
    }
  };
}

function applyUpdateManifest(manifest, env) {
  if (hasUpdateUrl(env)) {
    for (const permission of UPDATE_PERMISSIONS) {
      addPermission(manifest, permission);
    }
  }

  const waitSeconds = readWaitSeconds(env);
  if (waitSeconds !== null) {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
    setMetaData(application, WAIT_META_NAME, String(waitSeconds));
  }

  return manifest;
}

const withAndroidSelfUpdate = (config) => {
  const next = applyVersionCode(config, process.env);

  return withAndroidManifest(next, (mod) => {
    applyUpdateManifest(mod.modResults, process.env);

    return mod;
  });
};

withAndroidSelfUpdate.UPDATE_PERMISSIONS = UPDATE_PERMISSIONS;
withAndroidSelfUpdate.WAIT_META_NAME = WAIT_META_NAME;
withAndroidSelfUpdate.readVersionCode = readVersionCode;
withAndroidSelfUpdate.readWaitSeconds = readWaitSeconds;
withAndroidSelfUpdate.hasUpdateUrl = hasUpdateUrl;
withAndroidSelfUpdate.applyVersionCode = applyVersionCode;
withAndroidSelfUpdate.applyUpdateManifest = applyUpdateManifest;

module.exports = withAndroidSelfUpdate;
