const SCP_ADDRESS = /^[\w][\w.-]*@[\w][\w.-]*:(?![-:])(\S+)$/;
const HOST = /^(?:\[[\da-f:]+\]|[a-z\d])/i;
const CONTROL = /[\s\p{Cc}]/u;
const DOTS = /^\.+$/;
const NOT_AN_ADDRESS = 'that is not a repository address';
const ONLY_SAFE = 'only https and ssh addresses work here';
const HAS_SECRET = 'take the name and password out of the address. git uses your own sign-in.';

export type Address = { ok: true; url: string; name: string } | { ok: false; reason: string };

const named = (url: string, path: string): Address => {
  const name = path.replace(/\/+$/, '').split('/').at(-1)!.replace(/\.git$/, '');

  return name && !DOTS.test(name) && /^[\w.-]+$/.test(name) ? { ok: true, url, name } : { ok: false, reason: NOT_AN_ADDRESS };
};

export const addressOf = (typed: string): Address => {
  const url = typed.trim();
  const scp = CONTROL.test(url) ? null : url.match(SCP_ADDRESS);
  if (scp) {
    return named(url, scp[1]);
  }
  if (CONTROL.test(url) || !/^[a-z][a-z\d+.-]*:\/\//i.test(url) || !URL.canParse(url)) {
    return { ok: false, reason: NOT_AN_ADDRESS };
  }
  const { protocol, hostname, username, password, pathname } = new URL(url);
  if (protocol !== 'https:' && protocol !== 'ssh:') {
    return { ok: false, reason: ONLY_SAFE };
  }
  if (password || (username && protocol === 'https:')) {
    return { ok: false, reason: HAS_SECRET };
  }
  if (!HOST.test(hostname) || username.startsWith('-')) {
    return { ok: false, reason: NOT_AN_ADDRESS };
  }

  return named(url, pathname);
};
