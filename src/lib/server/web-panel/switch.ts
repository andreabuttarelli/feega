const ON = '1';

export const webPanelOn = (env: Record<string, string | undefined>): boolean => env.FEEGA_WEB_PANEL === ON;
