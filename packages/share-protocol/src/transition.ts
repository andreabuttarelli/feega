export const LEGACY_CUTOFF_S = 1798243200;

export const legacyAccepted = (nowSeconds: number) => nowSeconds < LEGACY_CUTOFF_S;
