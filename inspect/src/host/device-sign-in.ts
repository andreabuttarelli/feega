import { accountOfBody } from './account';
import { APP_URL, SignInEnd, type SignInOutcome } from './sign-in';

export type DeviceSignInDeps = {
  appUrl?: string;
  send?: typeof fetch;
  say: (line: string) => void;
  openBrowser: (url: string) => unknown;
  sleep?: (seconds: number) => Promise<unknown>;
  signal: AbortSignal;
};

type Started = { device_code: string; user_code: string; verification_url: string; interval: number; expires_in: number };

const START_PATH = '/api/v1/cli/device';
const TOKEN_PATH = '/api/v1/cli/device/token';
const HTTP_PENDING = 202;
const MS_PER_SECOND = 1000;

const post = (send: typeof fetch, appUrl: string, path: string, body: object) =>
  send(new URL(path, appUrl).toString(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const pause = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * MS_PER_SECOND));

export async function deviceSignIn({ appUrl = APP_URL, send = fetch, say, openBrowser, sleep = pause, signal }: DeviceSignInDeps): Promise<SignInOutcome> {
  const started = (await (await post(send, appUrl, START_PATH, {})).json()) as Started;

  say(`feega: open ${started.verification_url}`);
  say(`feega: and type the code ${started.user_code} if asked`);
  openBrowser(started.verification_url);

  for (let waited = 0; waited <= started.expires_in; waited += started.interval) {
    await sleep(started.interval);
    if (signal.aborted) {
      return { end: SignInEnd.Cancelled };
    }

    const reply = await post(send, appUrl, TOKEN_PATH, { device_code: started.device_code });
    if (reply.status === HTTP_PENDING) {
      continue;
    }

    const account = reply.ok ? accountOfBody((await reply.json()) as Record<string, unknown>) : null;

    return account ? { end: SignInEnd.Done, account } : { end: SignInEnd.Timeout };
  }

  return { end: SignInEnd.Timeout };
}
