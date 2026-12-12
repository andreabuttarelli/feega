import type { Persona, Severity } from '../webview/swarm-scenario';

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

export type Move =
  | { kind: ActionKind.Click; ref: string }
  | { kind: ActionKind.Type; ref: string; text: string }
  | { kind: ActionKind.Scroll; dy: number }
  | { kind: ActionKind.Go; url: string }
  | { kind: ActionKind.Done; success: boolean; summary: string };

export type NoteAction = { kind: ActionKind.Note; text: string; severity: Severity };

export type Action = Move | NoteAction;

export type Doing = Exclude<Move, { kind: ActionKind.Done }>;

export type LivePersona = Persona & { start: string; maxSteps: number };

export type Observation = { url: string; title: string; text: string; elements: Element[]; screenshot: string | null };

export type Turn = Observation & { persona: LivePersona; step: number; stepsLeft: number; last: string | null };

export type Outcome = { ok: boolean; error?: string };

export type Result = { persona: string; success: boolean; summary: string; steps: number };

export type Say = (text: string, severity: Severity) => Promise<void>;

export type Pilot = { decide: (turn: Turn, say: Say) => Promise<Move> };
