import { SUPPORT_ITEMS } from '../../../inspect/src/support';
import { MCP_DOCS_URL } from '../../../inspect/src/webview/onboarding-slides';
import { pageAllowed } from './marketplace';

const ALLOWED = new Set([MCP_DOCS_URL, ...SUPPORT_ITEMS.flatMap((item) => (item.url ? [item.url] : []))]);

export const shellUrlAllowed = (url: string): boolean => ALLOWED.has(url) || pageAllowed(url);
