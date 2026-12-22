import { describe, expect, it } from 'vitest';
import { Policy, POLICY_ROWS, confirmOf, policyOf } from './policy';

describe('the approvals policy', () => {
  it('lists the three policies, strictest first', () => {
    expect(POLICY_ROWS.map((row) => row.id)).toEqual([Policy.Ask, Policy.Edits, Policy.Auto]);
  });

  it('needs a confirmation when the phone makes the agent more permissive', () => {
    expect(confirmOf(Policy.Ask, Policy.Edits)).not.toBeNull();
    expect(confirmOf(Policy.Ask, Policy.Auto)).not.toBeNull();
    expect(confirmOf(Policy.Edits, Policy.Auto)).not.toBeNull();
  });

  it('needs none when it gets stricter or stays the same', () => {
    expect(confirmOf(Policy.Auto, Policy.Edits)).toBeNull();
    expect(confirmOf(Policy.Edits, Policy.Ask)).toBeNull();
    expect(confirmOf(Policy.Auto, Policy.Auto)).toBeNull();
  });

  it('says what the agent will be allowed to do without asking', () => {
    expect(confirmOf(Policy.Ask, Policy.Auto)?.body).toMatch(/without asking/i);
    expect(confirmOf(Policy.Ask, Policy.Edits)?.body).toMatch(/edit/i);
  });

  it('asks on the safe side when the policy is unknown', () => {
    expect(policyOf('nonsense')).toBe(Policy.Ask);
    expect(policyOf('auto')).toBe(Policy.Auto);
    expect(confirmOf(null, Policy.Edits)).not.toBeNull();
  });
});
