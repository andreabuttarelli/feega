const REQUIRED_PUBLIC_ENV = ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY', 'EXPO_PUBLIC_REVENUECAT_IOS_KEY'];

const missingPublicEnv = (env) => REQUIRED_PUBLIC_ENV.filter((name) => !env[name]?.trim());

const isReleaseBundle = (argv) => argv.includes('export:embed') && argv[argv.indexOf('--dev') + 1] === 'false';

function checkReleaseEnv(argv, env) {
  const missing = isReleaseBundle(argv) ? missingPublicEnv(env) : [];
  if (missing.length > 0) {
    throw new Error(`A Release build needs ${missing.join(', ')}. Set it in mobile/.env.local before archiving.`);
  }
}

module.exports = { checkReleaseEnv, missingPublicEnv };
