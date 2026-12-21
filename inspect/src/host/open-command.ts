export type OpenStep = [command: string, args: string[]];

const WEB_PROTOCOLS = new Set(['http:', 'https:']);

const OPENERS: Partial<Record<NodeJS.Platform, string[]>> = {
  darwin: ['open'],
  win32: ['rundll32', 'url.dll,FileProtocolHandler']
};

const FALLBACK_OPENER = ['xdg-open'];

export const isWebUrl = (url: string): boolean => URL.canParse(url) && WEB_PROTOCOLS.has(new URL(url).protocol);

export function openStep(platform: NodeJS.Platform, target: string): OpenStep {
  const [command, ...args] = OPENERS[platform] ?? FALLBACK_OPENER;

  return [command, [...args, target]];
}
