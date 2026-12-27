import { thanksPath } from '../download/path';
import { EDITOR_ICONS } from '../editor-icons';
import { DESKTOP_DMGS, EDITORS, DESKTOP_LINUX, DESKTOP_LINUX_DEB, DESKTOP_WINDOWS, DOCS_URL, DOWNLOAD_PATH, FEEGA_VERSION, IPHONE_URL, MARKETPLACE_URL, NODE_REQUIREMENT, NPX_COMMAND, OPEN_VSX_URL, VSCODE_REQUIREMENT } from '../links';
import { ANDROID_ICON, APPLE_ICON, LINUX_ICON, WINDOWS_ICON } from '../social-icons';
import { Scene } from './dither';

export enum GridPlacement {
  Home = 'home',
  Page = 'page'
}

export enum Arrow {
  Download = '↓',
  External = '↗'
}

export interface CardLink {
  readonly label: string;
  readonly href: string;
  readonly arrow: Arrow;
}

export interface DownloadCard {
  readonly name: string;
  readonly icon: string;
  readonly badge: string;
  readonly spec: string;
  readonly links: readonly CardLink[];
  readonly command?: string;
  readonly scene: Scene;
}

const AVAILABLE = 'available';
const BETA = 'beta';
const COMING_SOON = 'coming soon';

const NPM_ICON = `<svg aria-hidden="true" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M1.763 0C.786 0 0 .786 0 1.763v20.474C0 23.214.786 24 1.763 24h20.474c.977 0 1.763-.786 1.763-1.763V1.763C24 .786 23.214 0 22.237 0zM5.13 5.323l13.837.019-.009 13.836h-3.464l.01-10.382h-3.456L12.04 19.17H5.113z"/></svg>`;

const download = (label: string, target: string): CardLink => ({ label, href: thanksPath(target), arrow: Arrow.Download });

const external = (label: string, href: string): CardLink => ({ label, href, arrow: Arrow.External });

export const DOWNLOAD_CARDS: readonly DownloadCard[] = [
  {
    name: 'macOS',
    icon: APPLE_ICON,
    badge: AVAILABLE,
    spec: `.dmg, signed and notarized · ${FEEGA_VERSION}`,
    links: DESKTOP_DMGS.map((dmg) => download(dmg.arch, dmg.target)),
    scene: Scene.Dusk
  },
  {
    name: 'Windows',
    icon: WINDOWS_ICON,
    badge: BETA,
    spec: `.exe installer · ${FEEGA_VERSION}`,
    links: [download('Installer', DESKTOP_WINDOWS.target)],
    scene: Scene.Rain
  },
  {
    name: 'Linux',
    icon: LINUX_ICON,
    badge: AVAILABLE,
    spec: `.deb and AppImage · ${FEEGA_VERSION}`,
    links: [download('.deb', DESKTOP_LINUX_DEB.target), download('AppImage', DESKTOP_LINUX.target)],
    scene: Scene.Skyline
  },
  {
    name: 'iPhone',
    icon: APPLE_ICON,
    badge: BETA,
    spec: 'works with Feega 0.9.1 or newer on your computer',
    links: [external('TestFlight', IPHONE_URL)],
    scene: Scene.Sunset
  },
  {
    name: 'Android',
    icon: ANDROID_ICON,
    badge: COMING_SOON,
    spec: 'the same app, on its way',
    links: [],
    scene: Scene.Trail
  },
  {
    name: 'VS Code',
    icon: EDITOR_ICONS['VS Code'],
    badge: AVAILABLE,
    spec: VSCODE_REQUIREMENT,
    links: [external('Marketplace', MARKETPLACE_URL), external('Open VSX', OPEN_VSX_URL), ...EDITORS.filter((editor) => editor.id === 'cursor' || editor.id === 'windsurf').map((editor) => external(editor.label, editor.installUrl))],
    scene: Scene.Terminal
  },
  {
    name: 'npx feega',
    icon: NPM_ICON,
    badge: AVAILABLE,
    spec: NODE_REQUIREMENT,
    links: [],
    command: NPX_COMMAND,
    scene: Scene.Rings
  }
];

export const REQUIREMENTS_LABEL = 'System requirements and install steps:';

export const REQUIREMENT_LINKS: readonly { readonly label: string; readonly href: string }[] = [
  { label: 'Install guide', href: `${DOCS_URL}/getting-started/install/` },
  { label: 'Desktop app', href: `${DOCS_URL}/getting-started/desktop/` },
  { label: 'All downloads', href: DOWNLOAD_PATH }
];

