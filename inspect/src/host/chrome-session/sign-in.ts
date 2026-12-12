import type { Browser, SignInView } from '../../messages';
import { installedBrowsers, keychainService } from './browsers';
import type { Cookie } from './cookies';
import type { CookieJar } from './jar';
import type { Icons } from './browser-icons';
import { Problem, readSignIn, type KeyCache, type Password } from './read';

type Target = { jar: CookieJar; upstream: string };

type Synced = { browser: Browser; hostname: string; fingerprint: string };

export enum Skipped {
  Skipped = 'skipped'
}

export type Choice = Browser | Skipped;

export type SignInDeps = {
  home: string;
  appDirs?: string[];
  defaultBrowser?: () => Promise<Browser | null>;
  password: Password;
  keys?: KeyCache;
  icons?: (browsers: Browser[]) => Promise<Icons>;
  target: () => Target | null;
  choice: { get: () => Choice | null; set: (value: Choice | null) => Promise<unknown> };
  post: (view: SignInView) => unknown;
};

const fingerprintOf = (cookies: Cookie[]) => JSON.stringify([...cookies].sort((a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path)));

export function signIn(deps: SignInDeps) {
  let synced: Synced | null = null;
  let problem: Problem | null = null;
  let tried: SignInView['tried'] = null;
  let login = false;
  let revision = 0;
  let pending: Promise<void> | null = null;

  const chosen = (): Browser | null => {
    const value = deps.choice.get();

    return value === null || value === Skipped.Skipped ? null : value;
  };

  async function installed(): Promise<{ list: Browser[]; preferred: Browser | null }> {
    const all = await installedBrowsers(deps.home, deps.appDirs);
    const asked = (await deps.defaultBrowser?.()) ?? null;
    if (!asked || !all.includes(asked)) {
      return { list: all, preferred: null };
    }

    return { list: [asked, ...all.filter((browser) => browser !== asked)], preferred: asked };
  }

  const iconCache = new Map<string, Icons>();

  async function iconsOf(browsers: Browser[]): Promise<Icons> {
    const key = browsers.join(',');
    const held = iconCache.get(key);
    if (held || !deps.icons) {
      return held ?? {};
    }
    const made = await deps.icons(browsers);
    iconCache.set(key, made);

    return made;
  }

  const view = async (): Promise<SignInView> => {
    const { list: found, preferred } = await installed();

    return { installed: found, defaultBrowser: preferred, icons: await iconsOf(found), synced: synced?.browser ?? null, chosen: chosen(), asked: deps.choice.get() !== null, problem, tried, login, revision };
  };
  const publish = async () => void deps.post(await view());

  async function read(browser: Browser, reload: 'always' | 'on-change'): Promise<void> {
    const target = deps.target();
    if (!target) {
      return;
    }
    const url = new URL(target.upstream);
    const found = await readSignIn({ home: deps.home, browser, hostname: url.hostname, password: deps.password, keys: deps.keys });
    if ('problem' in found) {
      target.jar.clear();
      synced = null;
      problem = found.problem;
      tried = found.problem === Problem.NoneForApp ? { browser, origin: url.origin } : null;
      await publish();
      return;
    }
    const fingerprint = fingerprintOf(found.cookies);
    const changed = fingerprint !== synced?.fingerprint || synced?.browser !== browser;
    target.jar.set(found.cookies);
    synced = { browser, hostname: url.hostname, fingerprint };
    problem = null;
    tried = null;
    login = false;
    revision += reload === 'always' || changed ? 1 : 0;
    await publish();
  }

  const once = (work: () => Promise<void>): Promise<void> => {
    pending ??= work().finally(() => void (pending = null));

    return pending;
  };

  async function sync(browser: Browser): Promise<void> {
    if (!deps.target()) {
      return;
    }
    await deps.choice.set(browser);
    await once(() => read(browser, 'always'));
  }

  async function forget(): Promise<void> {
    const service = keychainService(synced?.browser ?? chosen() ?? ('' as Browser));
    await deps.choice.set(null);
    if (service) {
      await deps.keys?.drop(service);
    }
    deps.target()?.jar.clear();
    synced = null;
    problem = null;
    tried = null;
    login = false;
    await publish();
  }

  async function skip(): Promise<void> {
    await deps.choice.set(Skipped.Skipped);
    await publish();
  }

  async function attach(): Promise<void> {
    const target = deps.target();
    const browser = chosen();
    const hostname = target ? new URL(target.upstream).hostname : null;
    const holding = synced !== null && synced.browser === browser && synced.hostname === hostname && (target?.jar.size ?? 0) > 0;
    if (!target || !browser || holding) {
      await publish();
      return;
    }
    await once(() => read(browser, 'on-change'));
  }

  async function loginSeen(): Promise<void> {
    login = true;
    const browser = chosen();
    if (!browser || !deps.target()) {
      await publish();
      return;
    }
    await once(() => read(browser, 'on-change'));
  }

  return { view, sync, forget, skip, attach, loginSeen };
}
