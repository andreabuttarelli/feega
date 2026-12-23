import { Kind, kindOf } from '../../src/lib/cloud-env/keys';

export enum KeysExit {
  Done = 0,
  Refused = 1
}

type Var = { key: string; value: string };

export type Api = {
  open: (code: string, repo: string) => Promise<{ ok: true; project: string; names: string[] } | { ok: false; reason: string }>;
  send: (code: string, repo: string, vars: Var[]) => Promise<{ ok: true; names: string[] } | { ok: false; reason: string }>;
};

export type Ports = {
  vars: () => Promise<Record<string, string>>;
  repo: () => Promise<string | null>;
  api: Api;
  interactive: boolean;
  confirm: (names: string[]) => Promise<boolean>;
  say: (line: string) => void;
};

export type Options = { code: string; include: string[] };

const refuse = (say: Ports['say'], reason: string): KeysExit => (say(`feega: ${reason}`), KeysExit.Refused);

const list = (names: string[]): string => names.join(', ');

const sentLine = (names: string[]): string => `Sent ${names.length} ${names.length === 1 ? 'key' : 'keys'}: ${list(names)}.`;

export async function runKeysSend({ code, include }: Options, { vars, repo, api, interactive, confirm, say }: Ports): Promise<KeysExit> {
  const remote = await repo();
  if (!remote) {
    return refuse(say, 'this folder has no GitHub remote, so Feega cannot tell which project to send to.');
  }

  const opened = await api.open(code, remote);
  if (!opened.ok) {
    return refuse(say, opened.reason);
  }

  const found = await vars();
  const present = opened.names.filter((name) => (found[name] ?? '') !== '');
  const absent = opened.names.filter((name) => !present.includes(name));
  const strangers = include.filter((name) => !opened.names.includes(name));
  const secret = present.filter((name) => kindOf(name, found[name]) === Kind.Secret);
  const wanted = present.filter((name) => !secret.includes(name) || include.includes(name));
  const left = secret.filter((name) => !wanted.includes(name));

  strangers.forEach((name) => say(`${name} is not one of the keys this site needs.`));
  if (wanted.length === 0) {
    return refuse(say, 'Nothing to send.');
  }
  if (interactive && !(await confirm(wanted))) {
    return refuse(say, 'Nothing was sent.');
  }

  const sent = await api.send(code, remote, wanted.map((key) => ({ key, value: found[key] })));
  if (!sent.ok) {
    return refuse(say, sent.reason);
  }

  say(sentLine(sent.names));
  left.forEach((name) => say(`Left out: ${name}. Send it with --include ${name}.`));
  if (absent.length > 0) {
    say(`Not in your files: ${list(absent)}.`);
  }

  return KeysExit.Done;
}
