export type TokenSource = (name: string) => string;

const TOKENS: Record<string, string[]> = {
  bg: ['--sh-card', '--ui-panel'],
  raised: ['--sh-raised', '--ui-input'],
  text: ['--ui-text', '--vscode-foreground'],
  muted: ['--ui-text-2'],
  accent: ['--sh-warm', '--phone-pick'],
  blue: ['--phone-feega'],
  line: ['--ui-divider', '--ui-field-border'],
  radius: ['--ui-radius-md'],
  size: ['--ui-text-md']
};

const FALLBACK: Record<string, string> = { bg: '#1c1c1c', raised: '#2a2a2a', text: '#e8e8e8', muted: '#a0a0a0', accent: '#ff5100', blue: '#2a5cff', line: '#3a3a3a', radius: '8px', size: '13px' };

export function interactiveTokens(read: TokenSource): Record<string, string> {
  return Object.fromEntries(Object.entries(TOKENS).map(([name, sources]) => [name, sources.map((source) => read(source).trim()).find((value) => value !== '') ?? FALLBACK[name]]));
}
