const PILL_FROM_LENGTH = 2;

export type Badge = { text: string; pill: boolean };

export const tabCount = (count: number, cap = Infinity): Badge | null => {
  if (count <= 0) {
    return null;
  }

  const text = count > cap ? `${cap}+` : String(count);

  return { text, pill: text.length >= PILL_FROM_LENGTH };
};
