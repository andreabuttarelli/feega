import { addMessages, init } from 'svelte-i18n';
import en from '$lib/i18n/en.json';
import it from '$lib/i18n/it.json';

export const load = ({ url }: { url: URL }) => {
  addMessages('en', en);
  addMessages('it', it);
  init({ fallbackLocale: 'en', initialLocale: url.searchParams.get('lang') ?? 'en' });
};
