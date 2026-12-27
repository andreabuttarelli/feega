const { AndroidConfig, withAndroidManifest } = require('@expo/config-plugins');

const withAndroidCleartext = (config) =>
  withAndroidManifest(config, (next) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(next.modResults);
    application.$['android:usesCleartextTraffic'] = 'true';

    return next;
  });

module.exports = withAndroidCleartext;
