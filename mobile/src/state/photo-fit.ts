const PICTURE_JSON_OVERHEAD = 48;
const SLACK = 512;

export type Step = { edge: number; quality: number };

export const STEPS: Step[] = [
  { edge: 1600, quality: 0.7 },
  { edge: 1280, quality: 0.6 },
  { edge: 1024, quality: 0.5 },
  { edge: 800, quality: 0.45 },
  { edge: 640, quality: 0.4 },
  { edge: 480, quality: 0.35 },
  { edge: 320, quality: 0.3 }
];

export const photoBudget = (limit: number, rest: number, count: number): number => Math.max(0, Math.floor((limit - rest - SLACK) / count) - PICTURE_JSON_OVERHEAD);

export const bytesOf = (message: object): number => new TextEncoder().encode(JSON.stringify(message)).length;

export const resizeFor = (width: number, height: number, edge: number): { width: number } | { height: number } | null => {
  if (Math.max(width, height) <= edge) {
    return null;
  }

  return width >= height ? { width: edge } : { height: edge };
};
