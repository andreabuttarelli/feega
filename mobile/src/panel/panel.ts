export const PANEL_PATH = '/app/panel';
export const SESSION_PATH = '/mobile/session';

export const panelAddress = (base: string, devAddress: string | undefined, development: boolean): string => (development && devAddress ? devAddress : `${base}${PANEL_PATH}`);

export type SessionTokens = { access_token: string; refresh_token: string };

export const sessionRequest = (base: string, tokens: SessionTokens): { url: string; init: { method: string; headers: Record<string, string>; body: string } } => ({
  url: `${base}${SESSION_PATH}`,
  init: { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ access_token: tokens.access_token, refresh_token: tokens.refresh_token }) }
});
