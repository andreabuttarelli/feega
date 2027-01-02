import { DESKTOP_DMGS, DESKTOP_LINUX, DESKTOP_LINUX_DEB, DESKTOP_WINDOWS, IPHONE_URL, MARKETPLACE_URL, NPX_COMMAND, OPEN_VSX_URL } from '../../../packages/download-links/src/links';
import { Offer } from './offers';

export type OfferLink = { labelKey: string; href: string };

export type OfferCard = { name: string; specKey: string; actionKey: string; links: readonly OfferLink[]; command?: string };

const link = (label: string, href: string): OfferLink => ({ labelKey: `app.get.${label}`, href });

export const CATALOG: Record<Offer, OfferCard> = {
  [Offer.Mac]: { name: 'Mac', specKey: 'app.get.spec.mac', actionKey: 'app.get.downloadMac', links: [link('appleSilicon', DESKTOP_DMGS[0].href), link('intel', DESKTOP_DMGS[1].href)] },
  [Offer.Windows]: { name: 'Windows', specKey: 'app.get.spec.windows', actionKey: 'app.get.download', links: [link('installer', DESKTOP_WINDOWS.href)] },
  [Offer.Linux]: { name: 'Linux', specKey: 'app.get.spec.linux', actionKey: 'app.get.downloadLinux', links: [link('appImage', DESKTOP_LINUX.href), link('deb', DESKTOP_LINUX_DEB.href)] },
  [Offer.Iphone]: { name: 'iPhone', specKey: 'app.get.spec.iphone', actionKey: 'app.get.testflight', links: [link('testflight', IPHONE_URL)] },
  [Offer.Vscode]: { name: 'VS Code', specKey: 'app.get.spec.vscode', actionKey: 'app.get.marketplace', links: [link('marketplace', MARKETPLACE_URL), link('openVsx', OPEN_VSX_URL)] },
  [Offer.Npx]: { name: NPX_COMMAND, specKey: 'app.get.spec.npx', actionKey: 'app.download.copy', links: [], command: NPX_COMMAND }
};
