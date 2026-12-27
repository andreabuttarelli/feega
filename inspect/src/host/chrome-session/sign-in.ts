import type { Browser, SignInView } from '../../messages';
import { isLoginPath } from '../../login-page';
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
  onsigned?: (browser: Browser) => void;
  openIn?: (browser: Browser, url: string) => unknown;
  readTimeoutMs?: number;
};

const READ_TIMEOUT_MS = 20_000;

enum Outcome {
  TimedOut = 'timed-out'
}

const fingerprintOf = (cookies: Cookie[]) => JSON.stringify([...cookies].sort((a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path)));

export function signIn(deps: SignInDeps) {
  let synced: Synced | null = null;
  let problem: Problem | null = null;
  let tried: SignInView['tried'] = null;
  let login = false;
  const bounced = new Set<string>();
  let revision = 0;
  let busy: Browser | null = null;
  let attempt = 0;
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

    return { installed: found, defaultBrowser: preferred, icons: await iconsOf(found), synced: synced?.browser ?? null, chosen: chosen(), asked: deps.choice.get() !== null, problem, tried, login, revision, busy, bounced: [...bounced] };
  };
  const publish = async () => void deps.post(await view());

  const raced = <T>(work: Promise<T>): Promise<T | Outcome> => {
    let timer: ReturnType<typeof setTimeout>;
    const late = new Promise<Outcome>((resolve) => {
      timer = setTimeout(() => resolve(Outcome.TimedOut), deps.readTimeoutMs ?? READ_TIMEOUT_MS);
    });

    return Promise.race([work, late]).finally(() => clearTimeout(timer));
  };

  async function failWith(target: Target | null, found: Problem, browser: Browser, origin: string | null): Promise<void> {
    target?.jar.clear();
    synced = null;
    problem = found;
    tried = found === Problem.NoneForApp && origin ? { browser, origin } : null;
    busy = null;
    await publish();
  }

  const read = (browser: Browser, reload: 'always' | 'on-change'): Promise<void> => attemptRead(browser, reload).catch(() => failWith(deps.target(), Problem.Failed, browser, null));

  async function attemptRead(browser: Browser, reload: 'always' | 'on-change'): Promise<void> {
    const target = deps.target();
    if (!target) {
      await failWith(null, Problem.NoApp, browser, null);
      return;
    }
    const url = new URL(target.upstream);
    const mine = ++attempt;
    busy = browser;
    await publish();
    const found = await raced(readSignIn({ home: deps.home, browser, hostname: url.hostname, password: deps.password, keys: deps.keys })).catch((): Problem.Failed => Problem.Failed);
    if (mine !== attempt) {
      return;
    }
    if (found === Outcome.TimedOut) {
      await failWith(target, Problem.KeychainSlow, browser, null);
      return;
    }
    if (found === Problem.Failed) {
      await failWith(target, Problem.Failed, browser, null);
      return;
    }
    if ('problem' in found) {
      await failWith(target, found.problem, browser, url.origin);
      return;
    }
    const fingerprint = fingerprintOf(found.cookies);
    const changed = fingerprint !== synced?.fingerprint || synced?.browser !== browser;
    if (changed) {
      deps.onsigned?.(browser);
    }
    target.jar.set(found.cookies);
    if (reload === 'always' || changed) {
      bounced.clear();
    }
    synced = { browser, hostname: url.hostname, fingerprint };
    problem = null;
    tried = null;
    login = false;
    busy = null;
    revision += reload === 'always' || changed ? 1 : 0;
    await publish();
  }

  const once = (work: () => Promise<void>): Promise<void> => {
    pending ??= work().finally(() => void (pending = null));

    return pending;
  };

  async function sync(browser: Browser): Promise<void> {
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
    bounced.clear();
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

  async function open(browser: Browser): Promise<void> {
    const target = deps.target();
    if (!target) {
      return;
    }
    await deps.openIn?.(browser, new URL(target.upstream).origin);
  }

  async function loginSeen(path?: string): Promise<void> {
    login = true;
    if (path && !isLoginPath(path)) {
      bounced.add(path);
    }
    const browser = chosen();
    if (!browser || !deps.target()) {
      await publish();
      return;
    }
    await once(() => read(browser, 'on-change'));
  }

  return { view, sync, open, forget, skip, attach, loginSeen };
}
