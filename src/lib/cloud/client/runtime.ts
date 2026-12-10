export enum Runtime {
  Join = 'join',
  BrowserVm = 'browser_vm',
  Sandbox = 'sandbox'
}

export enum Requested {
  None = 'none',
  Browser = 'browser',
  Sandbox = 'sandbox'
}

export type RuntimeInput = {
  existingSid: string | null;
  sandboxAllowed: boolean;
  requested: Requested;
  defaultRuntime: Runtime.Sandbox | Runtime.BrowserVm;
};

export type Chosen = { runtime: Runtime.Join; sid: string } | { runtime: Runtime.BrowserVm } | { runtime: Runtime.Sandbox };

type Rule = { when: (input: RuntimeInput) => boolean; then: (input: RuntimeInput) => Chosen };

const RULES: Rule[] = [
  { when: (input) => input.existingSid !== null, then: (input) => ({ runtime: Runtime.Join, sid: input.existingSid as string }) },
  { when: (input) => !input.sandboxAllowed, then: () => ({ runtime: Runtime.BrowserVm }) },
  { when: (input) => input.requested === Requested.Browser, then: () => ({ runtime: Runtime.BrowserVm }) },
  { when: (input) => input.requested === Requested.Sandbox, then: () => ({ runtime: Runtime.Sandbox }) },
  { when: (input) => input.defaultRuntime === Runtime.BrowserVm, then: () => ({ runtime: Runtime.BrowserVm }) },
  { when: () => true, then: () => ({ runtime: Runtime.Sandbox }) }
];

export const runtimeOf = (input: RuntimeInput): Chosen => (RULES.find((rule) => rule.when(input)) as Rule).then(input);
