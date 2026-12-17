export const PITCH_PATH = '/pitch';
export const PITCH_PDF_PATH = `${PITCH_PATH}/pdf`;
export const PITCH_PRINT_PATH = `${PITCH_PATH}/print`;
export const PITCH_PDF_FILE = 'feega-pitch.pdf';
export const PITCH_PDF_STATIC = `static${PITCH_PATH}/${PITCH_PDF_FILE}`;

export const PITCH_ROBOTS = 'noindex, nofollow';
export const PITCH_PRIVATE_PATHS: readonly string[] = [PITCH_PATH, PITCH_PDF_PATH, PITCH_PRINT_PATH];

export const SLIDE_WIDTH = 1920;
export const SLIDE_HEIGHT = 1080;

export const PITCH_SLIDE_IDS: readonly string[] = [
  'cover',
  'problem-title',
  'problem',
  'problem-options',
  'e3c25592',
  '5d3e2cc3',
  'product',
  'product-how',
  'market-title',
  'market',
  'market-bottom-up',
  'market-people',
  'moat-title',
  'moat',
  'competition',
  'moat-hard',
  'teams-title',
  'teams',
  'traction-title',
  'traction',
  'traction-test',
  'retention',
  'retention-curve',
  'growth-plan-title',
  'roadmap',
  'financials',
  'path-10m',
  'founder-title',
  'founder',
  'ask-title',
  'ask',
  '797ebf94'
];

export const isPitchPath = (path: string): boolean => path === PITCH_PATH || path.startsWith(`${PITCH_PATH}/`);

export const slideFromHash = (hash: string, count: number): number => {
  const n = Number.parseInt(hash.replace('#', ''), 10);
  if (Number.isNaN(n)) {
    return 0;
  }

  return clampSlide(n - 1, count);
};

export const hashOfSlide = (index: number): string => `#${index + 1}`;

export const clampSlide = (index: number, count: number): number => Math.min(Math.max(index, 0), count - 1);

export const fitScale = (width: number, height: number): number => Math.min(width / SLIDE_WIDTH, height / SLIDE_HEIGHT);

export enum Swipe {
  Next = 'next',
  Prev = 'prev',
  None = 'none'
}

export enum Layout {
  Scaled = 'scaled',
  Reflow = 'reflow'
}

const REFLOW_MAX_WIDTH = 800;

export const layoutOf = (width: number, height: number): Layout => (width <= REFLOW_MAX_WIDTH || height > width ? Layout.Reflow : Layout.Scaled);

const SWIPE_MIN_PX = 50;

export const swipeOf = (dx: number, dy: number): Swipe => {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy)) {
    return Swipe.None;
  }

  return dx < 0 ? Swipe.Next : Swipe.Prev;
};
