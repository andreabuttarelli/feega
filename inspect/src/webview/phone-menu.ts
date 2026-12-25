const TESTFLIGHT_JOIN = /^https:\/\/testflight\.apple\.com\/join\/[A-Za-z0-9]+$/;

export const COPIED_MS = 1500;

type Shell = { foldersOnly?: true } | undefined;

export const phoneLinkOf = (link: string, shell: Shell): string | null => (shell?.foldersOnly && TESTFLIGHT_JOIN.test(link) ? link : null);
