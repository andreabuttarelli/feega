import { Caller, machineCallerOf, type MachineAuth } from '../cloud-sandbox/machine-auth';
import { ownProjectOf } from '../cloud-sandbox/own-project';
import type { TeamAccess } from '../figma/access';
import { ToolRefusal, type AppsPort } from '../mcp/ports';
import { RULES } from './rules';
import { ReadOutcome, RunState, type ProactiveStore } from './store';

const TOOL_CHARS = 200;
const TOO_LARGE = 'The answer is too large to take in. Ask for less at a time.';

export type Reader = { orgId: string; runId: string; apps: string[] };

export type ReaderPorts = {
  auth: MachineAuth;
  on: boolean;
  store: Pick<ProactiveStore, 'project' | 'open'>;
  home: (sandboxId: string) => Promise<{ orgId: string; projectId: string } | null>;
  access: (request: Request) => Promise<TeamAccess | Response>;
};

export type ReadPorts = { read: AppsPort['read']; log: ProactiveStore['logRead']; now: () => number };

export async function readerOf(request: Request, { auth, on, store, home, access }: ReaderPorts): Promise<Reader | null> {
  const caller = await machineCallerOf(request, auth);
  if (caller.kind !== Caller.Machine || !on || (await access(request)) instanceof Response) {
    return null;
  }
  const found = await ownProjectOf(caller, home);
  const project = found ? await store.project(found.projectId) : null;
  if (!project || project.orgId !== caller.orgId) {
    return null;
  }
  const run = (await store.open(project.projectId)).find((one) => one.state === RunState.Running);

  return run ? { orgId: project.orgId, runId: run.id, apps: project.followed } : null;
}

export async function readForRun({ read, log, now }: ReadPorts, reader: Reader, tool: string, args: Record<string, unknown>): Promise<unknown> {
  const line = (outcome: ReadOutcome, chars = 0) => log({ runId: reader.runId, orgId: reader.orgId, tool: tool.slice(0, TOOL_CHARS), outcome, chars, at: now() });
  const data = await read(reader.orgId, tool, args, reader.apps).catch(async (error) => {
    await line(ReadOutcome.Refused);
    throw error;
  });
  const chars = JSON.stringify(data ?? null).length;
  if (chars > RULES.readAnswerChars) {
    await line(ReadOutcome.TooLarge, chars);
    throw new ToolRefusal(TOO_LARGE);
  }
  await line(ReadOutcome.Answered, chars);

  return data;
}
