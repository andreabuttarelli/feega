import { LeanTool } from '../../../../npx/src/mcp/families';
import { ActionClass, leanActionsOf, leanEntryOf, leanToolOf, type ToolFacts } from './action-class';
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

const RISK_LEVEL: Record<Risk, number> = { [Risk.Low]: 0, [Risk.Medium]: 1, [Risk.High]: 2 };
const LOW_REVIEW: Review = { risk: Risk.Low, reason: '' };
const DEPLOY_ACTIONS = new Set(['deploy.set', 'feega_deploy_set']);
const PUSH_ACTIONS = new Set(['edit.open_pr', 'feega_edit_open_pr']);

const higherRisk = (a: Review, b: Review): Review => (RISK_LEVEL[b.risk] > RISK_LEVEL[a.risk] ? b : a);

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

function leanActionRisk(lean: LeanTool, action?: string): Review {
  if (action && DEPLOY_ACTIONS.has(action)) {
    return { risk: Risk.High, reason: 'it changes the deploy script' };
  }
  if (action && PUSH_ACTIONS.has(action)) {
    return { risk: Risk.Medium, reason: 'it pushes commits and opens a pull request' };
  }
  const lane = (action ? leanEntryOf(action)?.lean : undefined) ?? lean;
  if (lane === LeanTool.Delete) {
    return { risk: Risk.Medium, reason: 'it deletes data' };
  }
  if (lane === LeanTool.Helpers) {
    return { risk: Risk.Medium, reason: 'it starts or messages another agent' };
  }
  if (lane === LeanTool.Outward) {
    return { risk: Risk.Medium, reason: 'it sends or publishes outside the project' };
  }
  if (lane === LeanTool.Remember) {
    return { risk: Risk.Medium, reason: 'it writes to memory' };
  }

  return LOW_REVIEW;
}

function leanReview(input: ReviewInput): Review {
  const lean = leanToolOf(input.title);
  if (!lean) {
    return LOW_REVIEW;
  }
  const actions = leanActionsOf(input);
  if (actions.length === 0) {
    return leanActionRisk(lean);
  }

  return actions.map((action) => leanActionRisk(lean, action)).reduce(higherRisk, LOW_REVIEW);
}

export const ruleReviewer: Reviewer = (input) => {
  const row = ROWS.find((each) => each.test(input));
  const base = row ? { risk: row.risk, reason: row.reason } : LOW_REVIEW;

  return higherRisk(base, leanReview(input));
};

export function reviewed<T extends { mode: Mode; reason?: string }>(decision: T, review: Review): T {
  if (decision.mode !== Mode.Allow || review.risk === Risk.Low) {
    return decision;
  }

  return { ...decision, mode: Mode.Ask, reason: `Asking: ${review.reason}.` };
}
