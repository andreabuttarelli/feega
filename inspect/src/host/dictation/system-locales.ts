import { execFileSync } from 'node:child_process';

type LocalesPort = { platform: NodeJS.Platform; read: () => string; fallback: string };

const MAC_LANGUAGES = ['read', '-g', 'AppleLanguages'];
const LANGUAGE_TAG = /[A-Za-z]{2,3}(?:-[A-Za-z0-9]+)*/g;

function plainTag(tag: string): string {
  const { language, region } = new Intl.Locale(tag);

  return region ? `${language}-${region}` : language;
}

export function systemLocales({ platform, read, fallback }: LocalesPort): string[] {
  if (platform !== 'darwin') {
    return [fallback];
  }
  try {
    const chosen = (read().match(LANGUAGE_TAG) ?? []).map(plainTag);

    return chosen.length > 0 ? chosen : [fallback];
  } catch {
    return [fallback];
  }
}

export const machineLocales = () =>
  systemLocales({
    platform: process.platform,
    read: () => execFileSync('defaults', MAC_LANGUAGES, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }),
    fallback: Intl.DateTimeFormat().resolvedOptions().locale
  });
