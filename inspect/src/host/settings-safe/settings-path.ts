export const SETTINGS_DIR = '.feega';

export const isSettings = (path: string): boolean => {
  const clean = path.replace(/\\/g, '/').replace(/^(\.\/)+/, '');

  return clean === SETTINGS_DIR || clean.startsWith(`${SETTINGS_DIR}/`);
};
