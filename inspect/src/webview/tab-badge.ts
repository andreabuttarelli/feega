const PILL_FROM_LENGTH = 2;

export type Badge = { text: string; pill: boolean };

export const tabCount = (count: number): Badge | null => {
  if (count <= 0) {
    return null;
  }

  const text = String(count);

  return { text, pill: text.length >= PILL_FROM_LENGTH };
};
