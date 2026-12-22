export type SavedSummary = {
  linkUrl: string | null;
  pullUrl: string | null;
  savedAtMs: number | null;
  failures: number;
  error: string | null;
  copyUntilMs: number | null;
};

export const NOT_CONNECTED = 'github-not-connected';
export const NO_WRITE = 'no-write';
