const PLATFORM_NAMES: Record<string, string> = {
  darwin: 'macOS',
  win32: 'Windows',
  linux: 'Linux'
};

export function platformLabel(platform: string | null): string | null {
  return platform ? (PLATFORM_NAMES[platform] ?? platform) : null;
}
