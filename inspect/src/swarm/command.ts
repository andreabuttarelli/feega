import { Screen } from '../webview/swarm-scenario';
import { PilotKind } from '../webview/swarm-setup';

export enum CmdKind {
  Start = 'start',
  Stop = 'stop',
  Report = 'report'
}

export type PersonaSpec = { name?: string; goal: string; device?: Screen; start?: string };

export type Cmd = { kind: CmdKind.Start; personas: PersonaSpec[]; pilot: PilotKind } | { kind: CmdKind.Stop } | { kind: CmdKind.Report };

export type CmdReply = { ok: true; report?: string } | { ok: false; error: string };

const isScreen = (value: unknown): value is Screen => Object.values(Screen).includes(value as Screen);
const isPilot = (value: unknown): value is PilotKind => Object.values(PilotKind).includes(value as PilotKind);
const optionalText = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() !== '' ? value : undefined);

function specOf(raw: unknown): PersonaSpec | null {
  const row = raw as Record<string, unknown> | null;
  if (typeof row !== 'object' || row === null || typeof row.goal !== 'string' || row.goal.trim() === '') {
    return null;
  }
  if (row.device !== undefined && !isScreen(row.device)) {
    return null;
  }

  return { name: optionalText(row.name), goal: row.goal, device: row.device, start: optionalText(row.start) };
}

export function parseStart(raw: unknown, pilot: string | null): Cmd | null {
  const kind = pilot ?? PilotKind.Agent;
  if (!Array.isArray(raw) || raw.length === 0 || !isPilot(kind)) {
    return null;
  }
  const specs = raw.map(specOf);
  if (specs.some((spec) => spec === null)) {
    return null;
  }

  return { kind: CmdKind.Start, pilot: kind, personas: (specs as PersonaSpec[]).map((spec) => JSON.parse(JSON.stringify(spec))) };
}
