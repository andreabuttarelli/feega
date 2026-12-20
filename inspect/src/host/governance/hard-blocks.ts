import type { ToolFacts } from './action-class';

export type BlockList = { commands: string[]; paths: string[] };

export enum Touch {
  Read = 'read',
  Write = 'write'
}

export const NO_BLOCKS: BlockList = { commands: [], paths: [] };

const WRITING_KINDS = new Set(['edit', 'delete', 'move']);
const SEGMENT_SPLIT = /[;&|]+/;
const END = String.raw`(?=$|[/\s'"|;&])`;
const START = String.raw`(^|[\s/'"=@:~])`;
const NETWORK_TOOL = /\b(curl|wget|nc|ncat|netcat|scp|sftp|rsync|ftp|telnet|socat|ssh)\b/;

type Row = { reason: string; test: (text: string) => boolean };

const pathRow = (reason: string, source: string): Row => ({ reason, test: (text) => new RegExp(`${START}${source}`).test(text) });

const flagsOf = (segment: string): string[] => segment.split(/\s+/).filter((word) => word.startsWith('-'));

const forceDeletes = (command: string): boolean =>
  command.split(SEGMENT_SPLIT).some((part) => {
    const words = part.trim().replace(/^sudo\s+/, '');
    if (!/^rm\s/.test(words)) {
      return false;
    }
    const flags = flagsOf(words);
    const recursive = flags.some((flag) => flag === '--recursive' || /^-[a-zA-Z]*[rR]/.test(flag));
    const force = flags.some((flag) => flag === '--force' || /^-[a-zA-Z]*f/.test(flag));

    return recursive && force;
  });

const ENV_FILE = new RegExp(`${START}\\.env(\\.(?!example|sample|template)[\\w.-]+)?(?![\\w.-])`);

const COMMANDS: Row[] = [
  { reason: 'a recursive forced delete', test: forceDeletes },
  { reason: 'a force push', test: (text) => /\bgit\s+push\b[^;&|]*(\s--force(-with-lease)?(?=\s|=|$)|\s-f(?=\s|$)|\s\+\S)/.test(text) },
  { reason: 'a download piped into a shell', test: (text) => /\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z|da)?sh\b/.test(text) },
  { reason: 'sending an env file out', test: (text) => ENV_FILE.test(text) && NETWORK_TOOL.test(text) }
];

const CREDENTIAL_PATHS: Row[] = [
  pathRow('an SSH key folder', String.raw`\.ssh${END}`),
  pathRow('a private key', String.raw`id_(rsa|dsa|ecdsa|ed25519)(?![\w.])`),
  pathRow('AWS credentials', String.raw`\.aws${END}`),
  pathRow('a GPG key folder', String.raw`\.gnupg${END}`),
  pathRow('Google Cloud credentials', String.raw`\.config/gcloud${END}`),
  pathRow('a Kubernetes config', String.raw`\.kube/config(?![\w.])`),
  pathRow('a Docker login', String.raw`\.docker/config\.json`),
  pathRow('a credentials file', String.raw`\.(npmrc|netrc|git-credentials|pypirc)(?![\w.-])`),
  pathRow('the keychain', String.raw`Library/Keychains/`)
];

const ENV_FILES: Row[] = [{ reason: 'an env file', test: (text) => ENV_FILE.test(text) }];

const globOf = (glob: string): RegExp => {
  const body = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\u0000/g, '.*');

  return new RegExp(`(^|/)${body}$`);
};

const compiled = (source: string, make: (text: string) => RegExp): RegExp | null => {
  try {
    return make(source);
  } catch {
    return null;
  }
};

const matching = (rows: Row[], text: string): string | null => rows.find((row) => row.test(text))?.reason ?? null;

const refusal = (reason: string | null): string | null => (reason === null ? null : `Blocked: ${reason}`);

const userRows = (patterns: string[], make: (text: string) => RegExp, what: string): Row[] =>
  patterns.flatMap((source) => {
    const pattern = compiled(source, make);

    return pattern ? [{ reason: `${what} you blocked (${source})`, test: (text: string) => pattern.test(text) }] : [];
  });

export function blockedPath(path: string, user: BlockList, touch: Touch = Touch.Read): string | null {
  const text = path.replace(/\\/g, '/');
  const rows = [...CREDENTIAL_PATHS, ...(touch === Touch.Write ? ENV_FILES : []), ...userRows(user.paths, globOf, 'a path')];

  return refusal(matching(rows, text));
}

export function blockedBy(tool: ToolFacts, user: BlockList): string | null {
  const touch = WRITING_KINDS.has(tool.kind) ? Touch.Write : Touch.Read;
  const paths = (tool.paths ?? []).map((path) => blockedPath(path, user, touch));
  const command = tool.command === undefined ? null : refusal(matching([...COMMANDS, ...CREDENTIAL_PATHS, ...userRows(user.commands, (source) => new RegExp(source, 'i'), 'a command')], tool.command));

  return paths.find((reason) => reason !== null) ?? command;
}
