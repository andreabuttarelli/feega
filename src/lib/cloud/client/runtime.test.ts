import { describe, expect, it } from 'vitest';
import { Requested, Runtime, runtimeOf, type RuntimeInput } from './runtime';

const base: RuntimeInput = { existingSid: null, sandboxAllowed: true, requested: Requested.None, defaultRuntime: Runtime.Sandbox };

describe('which runtime opens a project', () => {
  it('joins a session that already exists, before anything else', () => {
    expect(runtimeOf({ ...base, existingSid: 'abc', requested: Requested.Browser })).toEqual({ runtime: Runtime.Join, sid: 'abc' });
  });

  it('takes the sandbox on any device when it is available', () => {
    expect(runtimeOf(base)).toEqual({ runtime: Runtime.Sandbox });
  });

  it('takes the browser VM when the sandbox is not available, even when asked for', () => {
    expect(runtimeOf({ ...base, sandboxAllowed: false })).toEqual({ runtime: Runtime.BrowserVm });
    expect(runtimeOf({ ...base, sandboxAllowed: false, requested: Requested.Sandbox })).toEqual({ runtime: Runtime.BrowserVm });
  });

  it('takes the browser VM when asked for', () => {
    expect(runtimeOf({ ...base, requested: Requested.Browser })).toEqual({ runtime: Runtime.BrowserVm });
  });

  it('rolls back to the browser VM by config, still honouring a request for the sandbox', () => {
    const rolledBack: RuntimeInput = { ...base, defaultRuntime: Runtime.BrowserVm };

    expect(runtimeOf(rolledBack)).toEqual({ runtime: Runtime.BrowserVm });
    expect(runtimeOf({ ...rolledBack, requested: Requested.Sandbox })).toEqual({ runtime: Runtime.Sandbox });
  });
});
