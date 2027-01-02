export const GITHUB_URL = 'https://github.com/andreabuttarelli/feega';

export const DESKTOP_RELEASE_URL = `${GITHUB_URL}/releases/download/desktop-latest`;

export const DESKTOP_DMGS = [
  { arch: 'Apple silicon', href: `${DESKTOP_RELEASE_URL}/Feega-mac-arm64.dmg`, target: 'dmg_apple_silicon' },
  { arch: 'Intel', href: `${DESKTOP_RELEASE_URL}/Feega-mac-x64.dmg`, target: 'dmg_intel' }
] as const;

export const DESKTOP_WINDOWS = { href: `${DESKTOP_RELEASE_URL}/Feega-win-x64.exe`, target: 'windows_exe' } as const;

export const DESKTOP_LINUX_FILE = 'Feega-linux-x64.AppImage';

export const DESKTOP_LINUX = { href: `${DESKTOP_RELEASE_URL}/${DESKTOP_LINUX_FILE}`, target: 'linux_appimage' } as const;

export const DESKTOP_LINUX_DEB_FILE = 'Feega-linux-x64.deb';

export const DESKTOP_LINUX_DEB = { href: `${DESKTOP_RELEASE_URL}/${DESKTOP_LINUX_DEB_FILE}`, target: 'linux_deb' } as const;

export const IPHONE_URL = 'https://testflight.apple.com/join/hqBymQHA';

export const EXTENSION_ID = 'andreabuttarelli.feega';

export const MARKETPLACE_URL = `https://marketplace.visualstudio.com/items?itemName=${EXTENSION_ID}`;

export const OPEN_VSX_URL = 'https://open-vsx.org/extension/AndreaButtarelli/feega';

export const NPX_COMMAND = 'npx feega';
