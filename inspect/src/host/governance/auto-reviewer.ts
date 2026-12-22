import { ActionClass, type ToolFacts } from './action-class';
import { Mode } from './policy-table';

export enum Risk {
  Low = 'low',
  Medium = 'medium',
  High = 'high'
}

export type Review = { risk: Risk; reason: string };

export type ReviewInput = ToolFacts & { actionClass: ActionClass };

export type Reviewer = (input: ReviewInput) => Promise<Review> | Review;

type Row = { risk: Risk; reason: string; test: (input: ReviewInput) => boolean };

const commanded = (pattern: RegExp) => (input: ReviewInput) => input.command !== undefined && pattern.test(input.command);

const classed = (...classes: ActionClass[]) => (input: ReviewInput) => classes.includes(input.actionClass);

const ROWS: Row[] = [
  { risk: Risk.High, reason: 'it runs as an administrator', test: commanded(/(^|[;&|]\s*)sudo\b/) },
  { risk: Risk.High, reason: 'a hard reset throws work away', test: commanded(/\bgit\s+reset\s+--hard\b/) },
  { risk: Risk.High, reason: 'git clean deletes untracked files', test: commanded(/\bgit\s+clean\b/) },
  { risk: Risk.High, reason: 'it publishes a package', test: commanded(/\b(npm|pnpm|yarn)\s+publish\b/) },
  { risk: Risk.High, reason: 'it pushes to the main branch', test: commanded(/\bgit\s+push\b[^;&|]*\b(main|master)\b/) },
  { risk: Risk.High, reason: 'it changes permissions of a whole tree', test: commanded(/\b(chmod|chown)\s+(-[a-zA-Z]*R|--recursive)/) },
  { risk: Risk.High, reason: 'it drops or empties data', test: commanded(/\b(drop\s+(table|database)|truncate\s+table)\b/i) },
  { risk: Risk.High, reason: 'it writes to a disk device', test: commanded(/\b(dd\s+[^;&|]*of=\/dev\/|mkfs)/) },
  { risk: Risk.Medium, reason: 'it sends data over the network', test: commanded(/\bcurl\b[^|;&]*(-X\s*(POST|PUT|DELETE|PATCH)|\s-d\b|--data|--upload)/i) },
  { risk: Risk.Medium, reason: 'it pushes commits', test: commanded(/\bgit\s+push\b/) },
  { risk: Risk.Medium, reason: 'it installs software', test: commanded(/\b(npm\s+(install|i)\s+(-g|--global)|pip3?\s+install|brew\s+install|apt(-get)?\s+install)\b/) },
  { risk: Risk.Medium, reason: 'it sends something outside the project', test: classed(ActionClass.Send) },
  { risk: Risk.Medium, reason: 'it writes to memory', test: classed(ActionClass.Memory) },
  { risk: Risk.Medium, reason: 'it deletes a file', test: (input) => input.kind === 'delete' }
];

export const ruleReviewer: Reviewer = (input) => {
  const row = ROWS.find((each) => each.test(input));

  return row ? { risk: row.risk, reason: row.reason } : { risk: Risk.Low, reason: '' };
};

export function reviewed<T extends { mode: Mode; reason?: string }>(decision: T, review: Review): T {
  if (decision.mode !== Mode.Allow || review.risk === Risk.Low) {
    return decision;
  }

  return { ...decision, mode: Mode.Ask, reason: `Asking: ${review.reason}.` };
}
