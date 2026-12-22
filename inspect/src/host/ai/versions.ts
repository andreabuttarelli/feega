const VERSION = /(\d+(?:\.\d+)*)/;

export const parseVersion = (text: string): number[] | null => {
  const found = VERSION.exec(text);

  return found ? found[1].split('.').map(Number) : null;
};

const compare = (a: number[], b: number[]): number => {
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) {
    const gap = (a[i] ?? 0) - (b[i] ?? 0);
    if (gap !== 0) {
      return gap;
    }
  }

  return 0;
};

export const atLeast = (version: string, minimum: string): boolean => {
  const [have, need] = [parseVersion(version), parseVersion(minimum)];

  return have !== null && need !== null && compare(have, need) >= 0;
};

export const sameMajor = (a: string, b: string): boolean => parseVersion(a)?.[0] === parseVersion(b)?.[0];
