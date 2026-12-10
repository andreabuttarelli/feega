import { describe, expect, it, vi } from 'vitest';
import { newTeam, NewTeamOutcome, NEW_TEAM_ERROR_KEY } from '$lib/team/new-team';
import type { Sent } from '$lib/dashboard/api';

const answer = (status: number, body: Record<string, unknown> = {}): Sent => ({ ok: status < 300, status, body });

describe('new team', () => {
  it('creates the team with a trimmed name', async () => {
    const create = vi.fn().mockResolvedValue(answer(201, { org_id: 'o2' }));

    expect(await newTeam('  Acme  ', create)).toBe(NewTeamOutcome.Created);
    expect(create).toHaveBeenCalledWith('Acme');
  });

  it('refuses a blank name without calling the server', async () => {
    const create = vi.fn();

    expect(await newTeam('   ', create)).toBe(NewTeamOutcome.InvalidName);
    expect(create).not.toHaveBeenCalled();
  });

  it('refuses a name over the limit without calling the server', async () => {
    const create = vi.fn();

    expect(await newTeam('a'.repeat(81), create)).toBe(NewTeamOutcome.InvalidName);
    expect(create).not.toHaveBeenCalled();
  });

  it.each([
    [400, NewTeamOutcome.InvalidName],
    [401, NewTeamOutcome.SignedOut],
    [402, NewTeamOutcome.FreeLimit],
    [500, NewTeamOutcome.Failed]
  ])('maps status %i', async (status, outcome) => {
    expect(await newTeam('Acme', vi.fn().mockResolvedValue(answer(status)))).toBe(outcome);
  });

  it('reports a thrown error as a failure', async () => {
    expect(await newTeam('Acme', vi.fn().mockRejectedValue(new Error('offline')))).toBe(NewTeamOutcome.Failed);
  });

  it('has a message for every refusal', () => {
    expect(Object.keys(NEW_TEAM_ERROR_KEY).sort()).toEqual(['failed', 'free_limit', 'invalid_name', 'signed_out']);
  });
});
