const UPPERCASE_EM = 0.8;
const LOWERCASE_EM = 0.6;
const WORD_BREAK = /\s+/;

export const WORD_EM_MIN = 2;
export const WORD_EM_MAX = 24;

export const wordEm = (text: string, uppercase: boolean): number => {
  const longest = Math.max(1, ...text.split(WORD_BREAK).map((word) => word.length));
  const em = Math.ceil(longest * (uppercase ? UPPERCASE_EM : LOWERCASE_EM));

  return Math.min(WORD_EM_MAX, Math.max(WORD_EM_MIN, em));
};

export const isUppercase = (text: string): boolean => text === text.toUpperCase();
