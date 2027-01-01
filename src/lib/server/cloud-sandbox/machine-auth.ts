import { CREDENTIAL_PREFIX, verifyCredential } from './machine-credential';

export enum Caller {
  NotMachine = 'not_machine',
  Refused = 'refused',
  Machine = 'machine'
}

export type MachineCaller = { kind: Caller.NotMachine } | { kind: Caller.Refused } | { kind: Caller.Machine; orgId: string; userId: string; sandboxId: string; projectId?: string };

export type MachineAuth = {
  secret: string | undefined;
  nowMs: () => number;
  live: (sandboxId: string, projectId?: string) => Promise<{ orgId: string; projectId?: string } | null>;
};

const BEARER = /^Bearer\s+/i;

export async function machineCallerOf(request: Request, auth: MachineAuth): Promise<MachineCaller> {
  const token = request.headers.get('authorization')?.replace(BEARER, '').trim();
  if (!token?.startsWith(CREDENTIAL_PREFIX)) {
    return { kind: Caller.NotMachine };
  }

  const claims = auth.secret ? await verifyCredential(token, auth.secret, auth.nowMs()) : null;
  const machine = claims ? await auth.live(claims.sbx, claims.prj) : null;
  if (!claims || machine?.orgId !== claims.org) {
    return { kind: Caller.Refused };
  }
  if (claims.prj !== undefined && machine.projectId !== claims.prj) {
    return { kind: Caller.Refused };
  }

  return { kind: Caller.Machine, orgId: claims.org, userId: claims.sub, sandboxId: claims.sbx, ...(machine.projectId && { projectId: machine.projectId }) };
}
