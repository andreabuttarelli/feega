import type { Persona, Severity } from '../webview/swarm-scenario';
import type { Mood, MoodPoint, MoodReport, Trait } from './mood';
import type { Verdict } from './verdict';

export enum ActionKind {
  Click = 'click',
  Type = 'type',
  Scroll = 'scroll',
  Go = 'go',
  Note = 'note',
  Done = 'done'
}

export enum Role {
  Link = 'link',
  Button = 'button',
  Input = 'input'
}

export type Rect = { x: number; y: number; w: number; h: number };

export type Element = { ref: string; text: string; role: Role; rect: Rect; href?: string; type?: string };

export type Move = { mood?: MoodReport } & (
  | { kind: ActionKind.Click; ref: string }
  | { kind: ActionKind.Type; ref: string; text: string }
  | { kind: ActionKind.Scroll; dy: number }
  | { kind: ActionKind.Go; url: string }
  | { kind: ActionKind.Done; success: boolean; summary: string; verdict?: Verdict }
);

export type NoteAction = { kind: ActionKind.Note; text: string; severity: Severity };

export type Action = Move | NoteAction;

export type Doing = Exclude<Move, { kind: ActionKind.Done }>;

export type Closing = Extract<Move, { kind: ActionKind.Done }>;

export type LivePersona = Persona & { start: string; maxSteps: number; trait?: Trait; mood?: Mood; brief?: string };

export type Observation = { loadMs?: number; url: string; title: string; text: string; elements: Element[]; screenshot: string | null };

export type Turn = Observation & { persona: LivePersona; step: number; stepsLeft: number; last: string | null; mood: Mood; abandoned?: string };

export type Outcome = { ok: boolean; error?: string };

export type Result = { persona: string; success: boolean; summary: string; steps: number; abandoned?: boolean; verdict?: Verdict; timeline: MoodPoint[] };

export type Say = (text: string, severity: Severity) => Promise<void>;

export type Pilot = { decide: (turn: Turn, say: Say) => Promise<Move> };
