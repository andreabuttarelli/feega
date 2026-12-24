const SIZES: Record<string, string> = {
  it: '340 MB',
  en: '380 MB'
};

const UNKNOWN_SIZE = 'a few hundred MB';

export function modelOffer(locale: string): string {
  const language = locale.split(/[-_]/)[0].toLowerCase();
  const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(language) ?? language;

  return `${name} needs Apple's speech model on this Mac (${SIZES[language] ?? UNKNOWN_SIZE}). Download it?`;
}
