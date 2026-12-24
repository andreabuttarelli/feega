export type Line = { from: 'feego' | 'you'; text: string };

const lines: Line[] = [];

export const remember = (from: Line['from'], text: string): Line => {
  const line: Line = { from, text };
  lines.push(line);

  return line;
};

export const threadShown = (): Line[] => [...lines];

export const threadLines = (): Line[] => (lines.some((line) => line.from === 'you') ? lines.map((line) => ({ ...line })) : []);

export const takeThread = (): Line[] => {
  const taken = threadLines();
  lines.splice(0);

  return taken;
};
