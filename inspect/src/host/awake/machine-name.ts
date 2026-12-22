const NAMES: Record<string, string> = { darwin: 'Mac', win32: 'PC' };

const FALLBACK = 'computer';

export const machineNameOf = (platform: string): string => NAMES[platform] ?? FALLBACK;
