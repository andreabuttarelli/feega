import { Severity } from '../webview/swarm-scenario';
import { ActionKind, type Action } from './types';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

const SEVERITIES = Object.values(Severity) as string[];

export function parseAction(raw: unknown): Action | null {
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
      return typeof raw.success === 'boolean' && isText(raw.summary) ? { kind: ActionKind.Done, success: raw.success, summary: raw.summary } : null;
    default:
      return null;
  }
}
