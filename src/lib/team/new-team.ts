import { createWorkspace, type Sent } from '$lib/dashboard/api';
import { MAX_TEAM_NAME } from '$lib/team/name';

export enum NewTeamOutcome {
  Created = 'created',
  InvalidName = 'invalid_name',
  FreeLimit = 'free_limit',
  SignedOut = 'signed_out',
  Failed = 'failed'
}

export type NewTeamRefusal = Exclude<NewTeamOutcome, NewTeamOutcome.Created>;

export const NEW_TEAM_ERROR_KEY: Record<NewTeamRefusal, string> = {
  [NewTeamOutcome.InvalidName]: 'app.team.new.error.invalidName',
  [NewTeamOutcome.FreeLimit]: 'app.team.new.error.freeLimit',
  [NewTeamOutcome.SignedOut]: 'app.team.new.error.signedOut',
  [NewTeamOutcome.Failed]: 'app.team.new.error.failed'
};

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_PAYMENT_REQUIRED = 402;

const OUTCOME_BY_STATUS: Record<number, NewTeamRefusal> = {
  [HTTP_BAD_REQUEST]: NewTeamOutcome.InvalidName,
  [HTTP_UNAUTHORIZED]: NewTeamOutcome.SignedOut,
  [HTTP_PAYMENT_REQUIRED]: NewTeamOutcome.FreeLimit
};

export async function newTeam(name: string, create: (name: string) => Promise<Sent> = createWorkspace): Promise<NewTeamOutcome> {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > MAX_TEAM_NAME) {
    return NewTeamOutcome.InvalidName;
  }

  try {
    const sent = await create(trimmed);
    return sent.ok ? NewTeamOutcome.Created : (OUTCOME_BY_STATUS[sent.status] ?? NewTeamOutcome.Failed);
  } catch {
    return NewTeamOutcome.Failed;
  }
}
