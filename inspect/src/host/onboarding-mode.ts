import { OnboardingMode } from '../messages';
import { SettingKey, type Settings } from '../settings';

export const CHAT_ONBOARDING_ENV = 'FEEGA_CHAT_ONBOARDING';

export const onboardingModeOf = (env: NodeJS.ProcessEnv, settings: Partial<Settings>): OnboardingMode =>
  env[CHAT_ONBOARDING_ENV] === '1' || settings[SettingKey.ChatOnboarding] === true ? OnboardingMode.Chat : OnboardingMode.Dialog;
