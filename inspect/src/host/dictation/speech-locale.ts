export const AUTO_LANGUAGE = 'auto';

export const FALLBACK_LOCALE = 'en-US';

export const SPEECH_LANGUAGES = [
  { locale: 'en-US', label: 'English' },
  { locale: 'it-IT', label: 'Italiano' },
  { locale: 'es-ES', label: 'Español' },
  { locale: 'fr-FR', label: 'Français' },
  { locale: 'de-DE', label: 'Deutsch' },
  { locale: 'pt-BR', label: 'Português' },
  { locale: 'nl-NL', label: 'Nederlands' },
  { locale: 'ru-RU', label: 'Русский' },
  { locale: 'ja-JP', label: '日本語' },
  { locale: 'ko-KR', label: '한국어' },
  { locale: 'zh-CN', label: '中文' }
];

export type LanguageSources = { chosen: string; ui: string; system: string };

const tagOf = (value: string) => value.replace('_', '-').toLowerCase();

const primaryOf = (tag: string) => tag.split('-')[0];

function known(value: string): string | null {
  const tag = tagOf(value);
  const exact = SPEECH_LANGUAGES.find((language) => tagOf(language.locale) === tag);
  const sameLanguage = SPEECH_LANGUAGES.find((language) => primaryOf(tagOf(language.locale)) === primaryOf(tag));

  return (exact ?? sameLanguage)?.locale ?? null;
}

export function speechLocale({ chosen, ui, system }: LanguageSources): string {
  return (chosen !== AUTO_LANGUAGE && known(chosen)) || known(ui) || known(system) || FALLBACK_LOCALE;
}
