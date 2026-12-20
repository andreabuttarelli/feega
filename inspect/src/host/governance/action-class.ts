export enum ActionClass {
  Read = 'read',
  Edit = 'edit',
  Run = 'run',
  Network = 'network',
  Send = 'send',
  Memory = 'memory',
  Approve = 'approve'
}

export type ToolFacts = { kind: string; title: string; command?: string; paths?: string[] };

export const word = (names: string): RegExp => new RegExp(`(?<![a-z])(${names})(?![a-z])`, 'i');

const BY_TITLE: { pattern: RegExp; actionClass: ActionClass }[] = [
  { pattern: word('approve|accept[_ ]proposal|proposal[_ ]accept'), actionClass: ActionClass.Approve },
  { pattern: word('memory|remember'), actionClass: ActionClass.Memory },
  { pattern: word('composio|send|publish|reply|forward|telegram|slack|whatsapp|tweet'), actionClass: ActionClass.Send }
];

const BY_KIND: Record<string, ActionClass> = {
  read: ActionClass.Read,
  search: ActionClass.Read,
  think: ActionClass.Read,
  edit: ActionClass.Edit,
  delete: ActionClass.Edit,
  move: ActionClass.Edit,
  execute: ActionClass.Run,
  fetch: ActionClass.Network
};

const TITLED_KINDS = new Set(['other', 'switch_mode']);

export function classOf({ kind, title }: ToolFacts): ActionClass {
  const titled = TITLED_KINDS.has(kind) ? BY_TITLE.find((row) => row.pattern.test(title)) : undefined;

  return titled?.actionClass ?? BY_KIND[kind] ?? ActionClass.Run;
}
