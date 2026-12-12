import type { Browser, SignInView } from '../../messages';
import { installedBrowsers } from './browsers';
import type { Cookie } from './cookies';
import type { CookieJar } from './jar';
import { readSignIn, type Password } from './read';

type Target = { jar: CookieJar; upstream: string };

type Synced = { browser: Browser; hostname: string; cookies: Cookie[] };

export type SignInDeps = {
  home: string;
  apps?: string;
  password: Password;
  target: () => Target | null;
  answered: { get: () => boolean; set: (value: boolean) => Promise<unknown> };
  post: (view: SignInView) => unknown;
};

export function signIn(deps: SignInDeps) {
  let synced: Synced | null = null;
  let problem: SignInView['problem'] = null;

  const view = async (): Promise<SignInView> => ({ installed: await installedBrowsers(deps.home, deps.apps), synced: synced?.browser ?? null, asked: deps.answered.get(), problem });
  const publish = async () => void deps.post(await view());

  async function sync(browser: Browser): Promise<void> {
    const target = deps.target();
    if (!target) {
      return;
    }
    const hostname = new URL(target.upstream).hostname;
    const found = await readSignIn({ home: deps.home, browser, hostname, password: deps.password });
    if ('problem' in found) {
      problem = found.problem;
      await publish();
      return;
    }
    problem = null;
    synced = { browser, hostname, cookies: found.cookies };
    target.jar.set(found.cookies);
    await deps.answered.set(true);
    await publish();
  }

  async function forget(): Promise<void> {
    synced = null;
    problem = null;
    deps.target()?.jar.clear();
    await publish();
  }

  async function skip(): Promise<void> {
    await deps.answered.set(true);
    await publish();
  }

  async function attach(): Promise<void> {
    const target = deps.target();
    if (synced && target && new URL(target.upstream).hostname === synced.hostname) {
      target.jar.set(synced.cookies);
    }
    await publish();
  }

  return { view, sync, forget, skip, attach };
}
