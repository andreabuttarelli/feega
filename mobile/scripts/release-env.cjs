const ACCOUNT_ENV = ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY'];
const REQUIRED_PUBLIC_ENV = {
  ios: [...ACCOUNT_ENV, 'EXPO_PUBLIC_REVENUECAT_IOS_KEY'],
  android: ACCOUNT_ENV
};

const platformOf = (argv) => (argv[argv.indexOf('--platform') + 1] === 'android' ? 'android' : 'ios');

const missingPublicEnv = (env, platform = 'ios') => REQUIRED_PUBLIC_ENV[platform].filter((name) => !env[name]?.trim());

const isReleaseBundle = (argv) => argv.includes('export:embed') && argv[argv.indexOf('--dev') + 1] === 'false';

function checkReleaseEnv(argv, env) {
  const missing = isReleaseBundle(argv) ? missingPublicEnv(env, platformOf(argv)) : [];
  if (missing.length > 0) {
    throw new Error(`A Release build needs ${missing.join(', ')}. Set it in mobile/.env.local before building.`);
  }
}

module.exports = { checkReleaseEnv, missingPublicEnv };
