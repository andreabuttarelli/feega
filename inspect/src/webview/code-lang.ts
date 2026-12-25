export const FOLD_LINES = 12;

const NAME = /^[a-z0-9+#_-]{1,20}$/;

const GRAMMARS = new Map([
  ['html', 'xml'],
  ['xml', 'xml'],
  ['svg', 'xml'],
  ['svelte', 'xml'],
  ['css', 'css'],
  ['js', 'javascript'],
  ['javascript', 'javascript'],
  ['jsx', 'javascript'],
  ['mjs', 'javascript'],
  ['ts', 'typescript'],
  ['typescript', 'typescript'],
  ['tsx', 'typescript'],
  ['json', 'json'],
  ['jsonc', 'json'],
  ['sh', 'bash'],
  ['bash', 'bash'],
  ['shell', 'bash'],
  ['zsh', 'bash'],
  ['console', 'bash']
]);

export const langOf = (fenceInfo: string): string | null => {
  const word = fenceInfo.trim().split(/\s+/)[0].toLowerCase();

  return NAME.test(word) ? word : null;
};

export const grammarOf = (lang: string): string | null => GRAMMARS.get(lang.toLowerCase()) ?? null;
