export const COPIED_MS = 1500;

type Shell = { shell?: 'tauri' } | undefined;

export const showsPhoneMenu = (shell: Shell): boolean => shell?.shell === 'tauri';
