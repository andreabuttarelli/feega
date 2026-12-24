import catalogue from '../webview/google-fonts.json';

const FAMILIES = new Set((catalogue as [string, string][]).map(([family]) => family));

export const isGoogleFont = (family: string): boolean => FAMILIES.has(family);
