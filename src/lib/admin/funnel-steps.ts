import type { UsageRow } from './usage-row';

export enum Step {
  Install = 'install',
  Opened = 'opened',
  ProjectDetected = 'project_detected',
  NoProject = 'no_project',
  FrameworkUnsupported = 'framework_unsupported',
  PreviewReady = 'preview_ready',
  DevServerFailed = 'dev_server_failed',
  ElementSelected = 'element_selected',
  FirstEdit = 'first_edit',
  Repeat = 'repeat'
}

export enum Tone {
  Kept = 'kept',
  Lost = 'lost'
}

type StepDef = {
  step: Step;
  label: string;
  from: Step | null;
  also?: Step;
  terminal: boolean;
  column: number;
  reachedAt: (events: UsageRow[]) => number | null;
};

const EDIT_EVENT = 'edit';
const SECOND = 2;

const time = (row: UsageRow) => Date.parse(row.created_at);
const day = (row: UsageRow) => row.created_at.slice(0, 10);

const firstOf = (event: string) => (events: UsageRow[]) => {
  const found = events.find((row) => row.event === event);

  return found ? time(found) : null;
};

const lastOf = (event: string) => (events: UsageRow[]) => {
  const found = events.filter((row) => row.event === event).at(-1);

  return found ? time(found) : null;
};

function repeatAt(events: UsageRow[]) {
  const firstEdit = events.find((row) => row.event === Step.FirstEdit);
  const install = events.find((row) => row.event === Step.Install);

  if (!firstEdit || !install) {
    return null;
  }

  const secondEdit = events.filter((row) => row.event === EDIT_EVENT)[SECOND - 1];
  const later = events.find((row) => day(row) > day(install));
  const times = [secondEdit, later].filter((row): row is UsageRow => row !== undefined).map(time);

  return times.length ? Math.min(...times) : null;
}

export const STEPS: readonly StepDef[] = [
  { step: Step.Install, label: 'Installed', from: null, terminal: false, column: 0, reachedAt: firstOf('install') },
  { step: Step.Opened, label: 'Opened', from: Step.Install, terminal: false, column: 1, reachedAt: firstOf('opened') },
  { step: Step.ProjectDetected, label: 'Project detected', from: Step.Opened, terminal: false, column: 2, reachedAt: firstOf('project_detected') },
  { step: Step.NoProject, label: 'No project', from: Step.Opened, terminal: true, column: 2, reachedAt: lastOf('no_project') },
  { step: Step.FrameworkUnsupported, label: 'Framework unsupported', from: Step.Opened, terminal: true, column: 2, reachedAt: lastOf('framework_unsupported') },
  { step: Step.PreviewReady, label: 'Preview ready', from: Step.ProjectDetected, terminal: false, column: 3, reachedAt: firstOf('preview_ready') },
  { step: Step.DevServerFailed, label: 'Dev server failed', from: Step.ProjectDetected, also: Step.Opened, terminal: true, column: 3, reachedAt: lastOf('dev_server_failed') },
  { step: Step.ElementSelected, label: 'Element selected', from: Step.PreviewReady, terminal: false, column: 4, reachedAt: firstOf('element_selected') },
  { step: Step.FirstEdit, label: 'First edit', from: Step.ElementSelected, terminal: false, column: 5, reachedAt: firstOf('first_edit') },
  { step: Step.Repeat, label: 'Edited again or came back', from: Step.FirstEdit, terminal: false, column: 6, reachedAt: repeatAt }
];

export const LEFT_LABEL = 'Left without error';
export const UNKNOWN_REASON = 'unknown';

export const stepDef = (step: string) => STEPS.find((def) => def.step === step);

export const childrenOf = (step: Step) => STEPS.filter((def) => def.from === step || def.also === step);

const NOISE_EVENTS = ['session_start', 'session_end'];

export const ACTION_EXCLUDED_EVENTS: readonly string[] = [...STEPS.map((def) => def.step), ...NOISE_EVENTS, 'error_webview', 'ai_session_error'];

export const toneOf = (terminal: boolean) => (terminal ? Tone.Lost : Tone.Kept);
