import { Screen } from '../webview/swarm-scenario';
import { PilotKind } from '../webview/swarm-setup';
import { METERS, type Mood } from './mood';

export enum CmdKind {
  Start = 'start',
  Stop = 'stop',
  Report = 'report'
}

export type PersonaSpec = { name?: string; goal: string; device?: Screen; start?: string; mood?: Mood; brief?: string; seed?: string };

export type Cmd = { kind: CmdKind.Start; personas: PersonaSpec[]; pilot: PilotKind } | { kind: CmdKind.Stop } | { kind: CmdKind.Report };

export type CmdReply = { ok: true; report?: string } | { ok: false; error: string };

const isScreen = (value: unknown): value is Screen => Object.values(Screen).includes(value as Screen);
const isPilot = (value: unknown): value is PilotKind => Object.values(PilotKind).includes(value as PilotKind);
const moodOf = (value: unknown): Mood | undefined => {
  const row = value as Record<string, unknown> | null;
  const valid = typeof row === 'object' && row !== null && METERS.every((meter) => typeof row[meter] === 'number' && Number.isFinite(row[meter]));

  return valid ? (Object.fromEntries(METERS.map((meter) => [meter, Math.min(Math.max(row[meter] as number, 0), 100)])) as Mood) : undefined;
};
const optionalText = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() !== '' ? value : undefined);

function specOf(raw: unknown): PersonaSpec | null {
  const row = raw as Record<string, unknown> | null;
  if (typeof row !== 'object' || row === null || typeof row.goal !== 'string' || row.goal.trim() === '') {
    return null;
  }
  if (row.device !== undefined && !isScreen(row.device)) {
    return null;
  }

  return { name: optionalText(row.name), goal: row.goal, device: row.device, start: optionalText(row.start), mood: moodOf(row.mood), brief: optionalText(row.brief), seed: optionalText(row.seed) };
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
