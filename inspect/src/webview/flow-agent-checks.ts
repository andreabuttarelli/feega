import { AgentProblemKind, StepKind, type AgentFinding, type Step } from '../host/flow-record';
import type { ActResult } from './flow-replay';

export enum AgentCheckKind {
  UnlabelledControl = 'unlabelled-control',
  AmbiguousTarget = 'ambiguous-target',
  SilentError = 'silent-error',
  NoFeedback = 'no-feedback'
}

export type AgentStepFinding = {
  kind: AgentCheckKind;
  stepIndex: number;
  label: string;
  src: string | null;
  detail: string;
};

type Observable = Pick<ActResult, 'url' | 'title' | 'text'>;

export type AgentStepInput = {
  step: Step;
  index: number;
  result: ActResult;
  previous?: Observable;
  matchCount?: number;
};

const INTERACTIVE = new Set([StepKind.Click, StepKind.Submit, StepKind.Input]);

const FEEDBACK_STEPS = new Set([StepKind.Click, StepKind.Submit]);

const GENERIC_NAMES = new Set([
  'element',
  'button',
  'link',
  'input',
  'field',
  'form',
  'submit',
  'item',
  'control',
  'icon',
  'div',
  'span'
]);

const VERB_PREFIX = /^(?:click|submit|type in|open|go to|scroll to)\s+/i;

const QUOTED = /^['"](.*)['"]$/;

const FIX_HINTS: Record<AgentCheckKind, string> = {
  [AgentCheckKind.UnlabelledControl]: 'Add a clear visible label or aria-label so agents can identify this control.',
  [AgentCheckKind.AmbiguousTarget]: 'Give this control a unique accessible name or selector to remove ambiguity.',
  [AgentCheckKind.SilentError]: 'Handle the failure and surface a clear, visible error message to the user.',
  [AgentCheckKind.NoFeedback]: 'Provide observable feedback (navigation, title, or status text change) after this action.'
};

function labelName(step: Step): string {
  const named = step.name?.trim();
  if (named) {
    return named;
  }

  const stripped = step.label.trim().replace(VERB_PREFIX, '').trim();
  const quoted = QUOTED.exec(stripped);
  return quoted ? quoted[1].trim() : stripped;
}

function isUnlabelled(step: Step): boolean {
  if (!INTERACTIVE.has(step.kind)) {
    return false;
  }

  const name = labelName(step).toLowerCase();
  return name.length === 0 || GENERIC_NAMES.has(name);
}

function ambiguityOf(input: AgentStepInput): string | null {
  if (input.matchCount !== undefined && input.matchCount > 1) {
    return `Matched ${input.matchCount} elements; add a unique label or selector.`;
  }

  if (INTERACTIVE.has(input.step.kind) && !input.step.src?.trim() && input.step.nth === undefined) {
    return 'Missing source locator and index disambiguation.';
  }

  return null;
}

function hasSignal(state: Observable): boolean {
  return state.url !== undefined || state.title !== undefined || state.text !== undefined;
}

function hasChange(prev: Observable, next: Observable): boolean {
  const urlChanged = next.url !== undefined && next.url !== prev.url;
  const titleChanged = next.title !== undefined && next.title !== prev.title;
  const textChanged = next.text !== undefined && next.text !== prev.text;

  return urlChanged || titleChanged || textChanged;
}

function hasNoFeedback(input: AgentStepInput): boolean {
  if (!FEEDBACK_STEPS.has(input.step.kind) || !input.result.ok || !input.previous) {
    return false;
  }

  return hasSignal(input.previous) && !hasChange(input.previous, input.result);
}

function findingOf(input: AgentStepInput, kind: AgentCheckKind, detail: string): AgentStepFinding {
  return {
    kind,
    stepIndex: input.index,
    label: input.step.label,
    src: input.step.src,
    detail
  };
}

export function evaluateAgentStep(input: AgentStepInput): AgentStepFinding[] {
  const findings: AgentStepFinding[] = [];

  if (isUnlabelled(input.step)) {
    findings.push(findingOf(input, AgentCheckKind.UnlabelledControl, 'Interactive control has no accessible name.'));
  }

  const ambiguity = ambiguityOf(input);
  if (ambiguity !== null) {
    findings.push(findingOf(input, AgentCheckKind.AmbiguousTarget, ambiguity));
  }

  if (!input.result.ok || input.result.error?.trim()) {
    const detail = input.result.error?.trim() || 'Action failed without an error message.';
    findings.push(findingOf(input, AgentCheckKind.SilentError, detail));
  }

  if (hasNoFeedback(input)) {
    findings.push(findingOf(input, AgentCheckKind.NoFeedback, 'Action produced no observable URL, title, or text change.'));
  }

  return findings;
}

export function agentFindingPrompt(flowName: string, finding: AgentStepFinding): string {
  const where = finding.src ? ` (${finding.src})` : '';
  return `Fix ${finding.kind} in flow "${flowName}" at step ${finding.stepIndex + 1} "${finding.label}"${where}: ${finding.detail} ${FIX_HINTS[finding.kind]}`;
}

const CHECK_KINDS: Record<AgentProblemKind, AgentCheckKind | null> = {
  [AgentProblemKind.AmbiguousTarget]: AgentCheckKind.AmbiguousTarget,
  [AgentProblemKind.UnlabelledControl]: AgentCheckKind.UnlabelledControl,
  [AgentProblemKind.NoFeedback]: AgentCheckKind.NoFeedback,
  [AgentProblemKind.SilentError]: AgentCheckKind.SilentError,
  [AgentProblemKind.MissingStructure]: null
};

export function findingPrompt(flowName: string, finding: AgentFinding): string {
  const kind = CHECK_KINDS[finding.kind];
  if (kind === null) {
    const where = finding.selector ? ` (${finding.selector})` : finding.route ? ` (${finding.route})` : '';
    const hint = finding.suggestion ?? 'Add clear semantic structure so agents can navigate this step.';

    return `Fix ${finding.kind} in flow "${flowName}" at step ${finding.step + 1}${where}: ${finding.message} ${hint}`;
  }
  const detail = finding.suggestion ? `${finding.message} ${finding.suggestion}` : finding.message;
  const label = finding.route ?? `Step ${finding.step + 1}`;

  return agentFindingPrompt(flowName, { kind, stepIndex: finding.step, label, src: finding.selector ?? null, detail });
}
