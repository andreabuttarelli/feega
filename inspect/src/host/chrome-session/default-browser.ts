import { join } from 'node:path';
import { browserOfBundle } from './browsers';
import { runTool, type Exec } from './keychain';
import type { Browser } from '../../messages';

const PLIST = 'Library/Preferences/com.apple.LaunchServices/com.apple.launchservices.secure.plist';
const HTTP = 'http';

type Handler = { LSHandlerURLScheme?: string; LSHandlerRoleAll?: string };

export function defaultBrowserOf(json: string): Browser | null {
  try {
    const handlers = (JSON.parse(json) as { LSHandlers?: Handler[] }).LSHandlers ?? [];
    const bundle = handlers.find((handler) => handler.LSHandlerURLScheme === HTTP)?.LSHandlerRoleAll;

    return bundle ? browserOfBundle(bundle) : null;
  } catch {
    return null;
  }
}

export async function defaultBrowser(home: string, run: Exec = runTool): Promise<Browser | null> {
  try {
    return defaultBrowserOf(await run('plutil', ['-convert', 'json', '-o', '-', join(home, PLIST)]));
  } catch {
    return null;
  }
}
