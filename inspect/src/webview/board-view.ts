import { ItemKind, type Item } from '../../../packages/boards/src/model';
import { blankView, parseView, serializeView, ViewStepKind, type ViewState, type ViewStep } from '../../../packages/boards/src/view';
import { Held, Outcome, type Result } from '../../../packages/boards/src/view-replay';
import { StepKind, labelOf, type Flow } from '../host/flow-record';
import { pageUrlOf } from './app-address';
import { SIZES, Size } from './sizes';
import type { StepEvent } from './page-bridge';
import { ServerState } from '../messages';

export enum Phase {
  Replaying = 'replaying',
  Ready = 'ready',
  Held = 'held',
  Failed = 'failed',
  Outdated = 'outdated'
}

export type Run = { phase: Phase; index: number; label: string; held: Held | null };

export const REPLAYING: Run = { phase: Phase.Replaying, index: -1, label: '', held: null };

export const OUTDATED: Run = { phase: Phase.Outdated, index: -1, label: '', held: null };

const READY: Run = { phase: Phase.Ready, index: -1, label: '', held: null };

const DEFAULT_BOX = { w: 390, h: 844 };

export const viewOf = (item: Item): ViewState | null => (item.kind === ItemKind.View ? parseView(item.content) : null);

export type VariantUrls = Record<string, string | null>;

export const viewUrlOf = (base: string | null, item: Item, variants: VariantUrls): string | null => {
  const state = viewOf(item);
  const from = state?.variant ? (variants[state.variant] ?? null) : base;

  return from && state ? pageUrlOf(state.route, from) : null;
};

const LABEL_TARGET = /'([^']+)'/;

const titleOf = (route: string): string => {
  const last = route.split('/').filter(Boolean).pop() ?? 'Home';

  return last.charAt(0).toUpperCase() + last.slice(1);
};

export const viewName = (item: Item): string => {
  const state = viewOf(item);
  if (!state) {
    return 'App view';
  }
  const step = state.steps[state.steps.length - 1];
  const detail = step ? (LABEL_TARGET.exec(step.label)?.[1] ?? step.label) : state.scroll.top > 0 ? 'Scrolled' : (state.device ?? 'Desktop');

  return `${titleOf(state.route)} · ${detail}`;
};

export function boxOfDevice(size: Size, custom: number | null = null): { w: number; h: number } {
  const spec = SIZES[size];

  return { w: spec.width ?? custom ?? DEFAULT_BOX.w, h: spec.height ?? DEFAULT_BOX.h };
}

export const viewContent = (state: ViewState): string => serializeView(state);

export const freshView = (route: string, device: string | null): string => serializeView(blankView(route, device));

export function runOf(result: Result, state: ViewState): Run {
  if (result.outcome === Outcome.Done) {
    return READY;
  }
  const label = state.steps[result.index]?.label ?? 'scroll position';

  return result.outcome === Outcome.Held ? { phase: Phase.Held, index: result.index, label, held: result.held } : { phase: Phase.Failed, index: result.index, label, held: null };
}

export const unreachable = (state: ViewState): Run => (state.steps.length > 0 ? OUTDATED : READY);

const STOPPED = new Set([Phase.Held, Phase.Failed, Phase.Outdated]);

export type Holding = { run: Run | undefined; pictured: boolean; down: boolean };

export const holdsPicture = ({ run, pictured, down }: Holding): boolean => run?.phase === Phase.Replaying || ((down || (run !== undefined && STOPPED.has(run.phase))) && pictured);

const PLUGIN_NOTE = 'Update the Feega plugin to replay steps.';

const HELD_WHY: Record<Held, string> = { [Held.Submit]: 'submits a form', [Held.Destructive]: 'changes or deletes data' };

export function noteOf(run: Run): string {
  if (run.phase === Phase.Held && run.held) {
    return `Stopped before step ${run.index + 1}: ${run.label}. It ${HELD_WHY[run.held]}.`;
  }

  if (run.phase === Phase.Outdated) {
    return PLUGIN_NOTE;
  }

  return run.phase === Phase.Failed ? `Step ${run.index + 1} could not run: ${run.label}. The app changed.` : '';
}

export function stepOf(event: StepEvent): ViewStep {
  const kind = event.kind === StepKind.Submit ? ViewStepKind.Submit : event.kind === StepKind.Input ? ViewStepKind.Input : event.kind === StepKind.Open ? ViewStepKind.Open : ViewStepKind.Click;

  return { kind, label: labelOf(event.kind, event.text), src: event.src, ...(event.text && { name: event.text }), ...(event.nth !== undefined && { nth: event.nth }), ...(event.value !== undefined && { value: event.value }) };
}

const REPLAYABLE = new Set<string>([StepKind.Click, StepKind.Submit, StepKind.Input, StepKind.Open]);

export function viewFromFlow(flow: Pick<Flow, 'start' | 'steps'>, index: number, device: string | null): ViewState {
  const before = flow.steps.slice(0, index);
  const scrolled = [...before].reverse().find((step) => step.kind === StepKind.Scroll)?.scroll ?? 0;
  const steps = before.filter((step) => REPLAYABLE.has(step.kind) && !step.gesture).map((step) => ({ kind: step.kind as unknown as ViewStepKind, label: step.label, src: step.src, ...(step.name && { name: step.name }), ...(step.nth !== undefined && { nth: step.nth }), ...(step.value !== undefined && { value: step.value }) }));

  return { route: flow.start, device, scroll: { top: scrolled, inner: [] }, steps };
}

const APP_NOTES: Partial<Record<ServerState, string>> = { [ServerState.Stopped]: "The app isn't running.", [ServerState.Restarting]: 'The app is restarting.' };

export const appNote = (state: ServerState): string | null => APP_NOTES[state] ?? null;

export const appIsDown = (state: ServerState): boolean => appNote(state) !== null;
