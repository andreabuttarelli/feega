export enum Policy {
  Ask = 'ask',
  Edits = 'edits',
  Auto = 'auto'
}

export type PolicyRow = { id: Policy; name: string; hint: string };

export const POLICY_ROWS: PolicyRow[] = [
  { id: Policy.Ask, name: 'Ask every time', hint: 'Every tool call waits for your answer.' },
  { id: Policy.Edits, name: 'Allow edits, ask for commands', hint: 'File edits and reads go through. Commands and fetches ask.' },
  { id: Policy.Auto, name: 'Auto', hint: 'No prompts in normal work. Hard blocks and your rules still stop it.' }
];

const STRICTEST_FIRST = POLICY_ROWS.map((row) => row.id);

export const POLICY_DEFAULT = Policy.Ask;

export const policyOf = (value: unknown): Policy => STRICTEST_FIRST.find((policy) => policy === value) ?? POLICY_DEFAULT;

export type Confirm = { title: string; body: string; action: string };

const CONFIRMS: Record<Exclude<Policy, Policy.Ask>, Confirm> = {
  [Policy.Edits]: { title: 'Allow edits without asking?', body: 'Your agents will edit and read files without asking. Commands and fetches still ask. This applies to every chat, on your computer too.', action: 'Allow edits' },
  [Policy.Auto]: { title: 'Run without asking?', body: 'Your agents will work without asking, commands included. Hard blocks and your rules still stop them. This applies to every chat, on your computer too.', action: 'Allow all' }
};

export const confirmOf = (from: Policy | null, to: Policy): Confirm | null => {
  if (to === Policy.Ask) {
    return null;
  }

  const was = from === null ? -1 : STRICTEST_FIRST.indexOf(from);

  return STRICTEST_FIRST.indexOf(to) > was ? CONFIRMS[to] : null;
};
