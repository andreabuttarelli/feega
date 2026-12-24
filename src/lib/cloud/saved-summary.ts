export type SavedSummary = {
  linkUrl: string | null;
  pullUrl: string | null;
  savedAtMs: number | null;
  failures: number;
  error: string | null;
  copyUntilMs: number | null;
  hasCopy: boolean;
  allowUrl: string | null;
  owner?: string | null;
  privateOnly?: boolean;
  notes?: string[];
  heldFiles?: string[];
};

export const NOT_CONNECTED = 'github-not-connected';
export const NO_WRITE = 'no-write';
export const NO_WRITE_ASKED = 'no-write:asked';
