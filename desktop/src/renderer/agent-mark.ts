import { el } from '../../../packages/home-ui/src/dom';
import { ACP_LOGOS, AGENT_LOGOS, LOGO_IDS } from '../../../inspect/src/webview/agent-logos';

const MARK_SIZE = 20;

export const markOf = (id: string, label: string): HTMLElement => {
  const logoId = LOGO_IDS[id];
  const logo = logoId ? AGENT_LOGOS[logoId] : ACP_LOGOS[id];
  if (!logo) {
    return el('span', { class: 'mark initial', text: label.charAt(0).toUpperCase() });
  }

  return el('span', { class: 'mark', html: `<svg viewBox="${logo.viewBox}" width="${MARK_SIZE}" height="${MARK_SIZE}" fill="currentColor" role="img" aria-label="${logo.label}"><path d="${logo.path}"/></svg>` });
};
