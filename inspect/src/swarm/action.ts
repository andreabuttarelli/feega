import { Severity } from '../webview/swarm-scenario';
import { METERS, type MoodReport } from './mood';
import { parseVerdict } from './verdict';
import { ActionKind, type Action } from './types';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

const SEVERITIES = Object.values(Severity) as string[];

function moodOf(raw: unknown): MoodReport | undefined {
  if (!isObject(raw)) {
    return undefined;
  }
  const delta = Object.fromEntries(METERS.flatMap((meter) => (typeof raw[meter] === 'number' ? [[meter, raw[meter]]] : [])));

  return { delta, reason: typeof raw.reason === 'string' ? raw.reason : '' };
}

export function parseAction(raw: unknown): Action | null {
  const action = bare(raw);
  const mood = isObject(raw) ? moodOf(raw.mood) : undefined;

  return action && mood && action.kind !== ActionKind.Note ? { ...action, mood } : action;
}

function bare(raw: unknown): Action | null {
  if (!isObject(raw)) {
    return null;
  }
  switch (raw.kind) {
    case ActionKind.Click:
      return isText(raw.ref) ? { kind: ActionKind.Click, ref: raw.ref } : null;
    case ActionKind.Type:
      return isText(raw.ref) && typeof raw.text === 'string' ? { kind: ActionKind.Type, ref: raw.ref, text: raw.text } : null;
    case ActionKind.Scroll:
      return typeof raw.dy === 'number' && Number.isFinite(raw.dy) ? { kind: ActionKind.Scroll, dy: raw.dy } : null;
    case ActionKind.Go:
      return isText(raw.url) ? { kind: ActionKind.Go, url: raw.url } : null;
    case ActionKind.Note:
      return isText(raw.text) ? { kind: ActionKind.Note, text: raw.text, severity: SEVERITIES.includes(raw.severity as string) ? (raw.severity as Severity) : Severity.Friction } : null;
    case ActionKind.Done:
      return typeof raw.success === 'boolean' && isText(raw.summary) ? { kind: ActionKind.Done, success: raw.success, summary: raw.summary, ...(parseVerdict(raw.verdict) ? { verdict: parseVerdict(raw.verdict)! } : {}) } : null;
    default:
      return null;
  }
}
