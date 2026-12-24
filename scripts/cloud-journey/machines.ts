import { secretNamed } from './keys';
import { isJourneyBox, JOURNEY_PREFIX } from './namespace';

export type Box = { id: string; name: string; status: string; metadata?: Record<string, string> | null; template?: string };

const API = 'https://api.agent37.com/v1';
const MACHINE = 'https://sandbox.agent37.app/v1';
const CLEANUP_ATTEMPTS = 3;

const keyOf = (): string => secretNamed('AGENT37_API_KEY');

async function apiCall(method: string, path: string, body?: object): Promise<any> {
  const response = await fetch(`${API}${path}`, { method, headers: { authorization: `Bearer ${keyOf()}`, 'content-type': 'application/json' }, ...(body && { body: JSON.stringify(body) }) });
  const text = await response.text();

  return text ? JSON.parse(text) : {};
}

export async function journeyBoxes(): Promise<Box[]> {
  const listed = await apiCall('GET', '/instances');

  return ((listed.data ?? []) as Box[]).filter((box) => isJourneyBox(box) && box.name.startsWith(JOURNEY_PREFIX));
}

export const boxNamed = async (productName: string): Promise<Box | null> => (await journeyBoxes()).find((box) => box.name === productName.replace(/^fs-/, JOURNEY_PREFIX)) ?? null;

export type Exec = { exitCode: number; stdout: string; stderr: string };

export async function exec(id: string, command: string): Promise<Exec> {
  const response = await fetch(`${MACHINE}/instances/${id}/exec`, { method: 'POST', headers: { 'x-agent37-key': keyOf(), 'content-type': 'application/json' }, body: JSON.stringify({ command }) });
  const body = (await response.json()) as { exit_code?: number; stdout?: string; stderr?: string };

  return { exitCode: body.exit_code ?? -1, stdout: body.stdout ?? '', stderr: body.stderr ?? '' };
}

export async function removeAllJourneyBoxes(): Promise<number> {
  let removed = 0;
  for (let attempt = 0; attempt < CLEANUP_ATTEMPTS; attempt++) {
    const boxes = await journeyBoxes();
    await Promise.all(boxes.map((box) => apiCall('DELETE', `/instances/${box.id}`)));
    removed += boxes.length;
    if (boxes.length === 0) {
      break;
    }
  }

  return removed;
}

type BoxEvent = { type: string; at: number };

const RUNNING_EVENT = 'instance.started';
const STOPPED_EVENT = 'instance.stopped';
const EVENT_WINDOW_DAYS = 2;
const DAY_MS = 86_400_000;

const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export async function runSeconds(id: string): Promise<number> {
  const now = Date.now();
  const { events } = await apiCall('GET', `/instances/${id}/events?from=${dayOf(now - EVENT_WINDOW_DAYS * DAY_MS)}&to=${dayOf(now + DAY_MS)}`);
  const ordered = ((events ?? []) as BoxEvent[]).sort((a, b) => a.at - b.at);
  let startedAt: number | null = null;
  let seconds = 0;
  for (const event of ordered) {
    if (event.type === RUNNING_EVENT && startedAt === null) {
      startedAt = event.at;
    }
    if (event.type === STOPPED_EVENT && startedAt !== null) {
      seconds += event.at - startedAt;
      startedAt = null;
    }
  }

  return startedAt === null ? seconds : seconds + (Math.floor(now / 1000) - startedAt);
}
