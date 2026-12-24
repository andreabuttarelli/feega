export enum HelperEventKind {
  Pid = 'pid',
  Ready = 'ready',
  Warm = 'warm',
  Model = 'model',
  Engine = 'engine',
  Level = 'level',
  Text = 'text',
  Error = 'error',
  Exit = 'exit'
}

export enum ModelState {
  Ready = 'ready',
  Missing = 'missing',
  Unsupported = 'unsupported'
}

export enum HelperError {
  Unavailable = 'unavailable',
  Denied = 'denied',
  NoInput = 'no-input'
}

export type HelperEvent =
  | { kind: HelperEventKind.Pid; pid: number }
  | { kind: HelperEventKind.Ready; live: boolean }
  | { kind: HelperEventKind.Warm; live: boolean }
  | { kind: HelperEventKind.Model; state: ModelState }
  | { kind: HelperEventKind.Engine; name: string }
  | { kind: HelperEventKind.Level; level: number }
  | { kind: HelperEventKind.Text; text: string; final: boolean; segments: { text: string; t: number; d: number }[] }
  | { kind: HelperEventKind.Error; code: string }
  | { kind: HelperEventKind.Exit };

const SECONDS_TO_MS = 1000;

function wordsOf(raw: unknown): { text: string; t: number; d: number }[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw.map((row: { text?: unknown; t?: unknown; d?: unknown }) => ({ text: String(row.text ?? ''), t: Math.round(Number(row.t ?? 0) * SECONDS_TO_MS), d: Math.round(Number(row.d ?? 0) * SECONDS_TO_MS) }));
}

export function helperEventOf(line: string): HelperEvent | null {
  let row: Record<string, unknown>;
  try {
    row = JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
  switch (row.event) {
    case HelperEventKind.Pid:
      return typeof row.pid === 'number' ? { kind: HelperEventKind.Pid, pid: row.pid } : null;
    case HelperEventKind.Ready:
      return { kind: HelperEventKind.Ready, live: row.live === true };
    case HelperEventKind.Warm:
      return { kind: HelperEventKind.Warm, live: row.live === true };
    case HelperEventKind.Model:
      return Object.values(ModelState).includes(row.state as ModelState) ? { kind: HelperEventKind.Model, state: row.state as ModelState } : null;
    case HelperEventKind.Engine:
      return typeof row.name === 'string' ? { kind: HelperEventKind.Engine, name: row.name } : null;
    case HelperEventKind.Level:
      return typeof row.v === 'number' ? { kind: HelperEventKind.Level, level: row.v } : null;
    case HelperEventKind.Text:
      return typeof row.text === 'string' ? { kind: HelperEventKind.Text, text: row.text, final: row.final === true, segments: wordsOf(row.segments) } : null;
    case HelperEventKind.Error:
      return { kind: HelperEventKind.Error, code: String(row.code) };
    case HelperEventKind.Exit:
      return { kind: HelperEventKind.Exit };
    default:
      return null;
  }
}
