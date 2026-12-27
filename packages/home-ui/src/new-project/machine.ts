import { CLEAN_SLOT, SLOTS, Source, type BuildFailure, type FailReason, type BuildLine, type Imported, type ImportProblem, type Look, type Options } from './model';
import { fitsSlot } from './slots';

export enum Moment {
  Ask = 'ask',
  Looks = 'looks',
  Building = 'building'
}

export enum Wait {
  Working = 'working',
  Ready = 'ready',
  Failed = 'failed'
}

export type Column = { wait: Wait.Working; role: string; doing: string; step: number; steps: number; slow?: true } | { wait: Wait.Ready; look: Look } | { wait: Wait.Failed; reason: FailReason };

export type State = {
  moment: Moment;
  request: string;
  source: Source;
  options: Options;
  optionsOpen: boolean;
  round: number;
  columns: Record<number, Column>;
  picked: number | null;
  imported: Imported | null;
  lines: BuildLine[];
  done: boolean;
  failure: BuildFailure | null;
  problem: ImportProblem | null;
};

export type Action =
  | { kind: 'type'; request: string }
  | { kind: 'source'; source: Source }
  | { kind: 'options'; open: boolean }
  | { kind: 'option'; change: Partial<Options> }
  | { kind: 'submit' }
  | { kind: 'column'; slot: number; column: Column }
  | { kind: 'slow'; slot: number }
  | { kind: 'imported'; imported: Imported }
  | { kind: 'pick'; slot: number }
  | { kind: 'more' }
  | { kind: 'back' }
  | { kind: 'choose' }
  | { kind: 'line'; line: BuildLine }
  | { kind: 'finished' }
  | { kind: 'failed'; reason: BuildFailure }
  | { kind: 'revise' }
  | { kind: 'problem'; problem: ImportProblem };

type Of<K extends Action['kind']> = Extract<Action, { kind: K }>;

type Reducers = { [K in Action['kind']]: (state: State, action: Of<K>) => State };

export const start = (options: Options): State => ({ moment: Moment.Ask, request: '', source: Source.NewLook, options, optionsOpen: false, round: 0, columns: {}, picked: null, imported: null, lines: [], done: false, failure: null, problem: null });

export const canSubmit = (state: State) => state.request.trim().length > 0;

export const chosenLook = (state: State): Look | null => {
  const column = state.picked === null ? undefined : state.columns[state.picked];

  return column?.wait === Wait.Ready ? column.look : null;
};

export const settled = (state: State) => SLOTS.every((slot) => state.columns[slot]?.wait === Wait.Ready || state.columns[slot]?.wait === Wait.Failed);

export const allReady = (state: State) => SLOTS.every((slot) => state.columns[slot]?.wait === Wait.Ready);

const toLooks = (state: State): State => ({ ...state, moment: Moment.Looks, columns: {}, picked: null, imported: null, problem: null });

const fromImport = (state: State, imported: Imported): State => ({ ...state, imported, columns: { 0: { wait: Wait.Ready, look: imported.look } }, picked: 0 });

const inLooks = (state: State, next: State) => (state.moment === Moment.Looks ? next : state);

const allowed = (state: State, slot: number, column: Column) => state.source !== Source.NewLook || column.wait !== Wait.Ready || fitsSlot(slot, column.look);

const kept = (state: State, slot: number, column: Column): Column => {
  const before = state.columns[slot];

  return column.wait === Wait.Working && before?.wait === Wait.Working && before.slow ? { ...column, slow: true } : column;
};

const slowed = (state: State, slot: number): State => {
  const column = state.columns[slot];

  return column?.wait === Wait.Working ? { ...state, columns: { ...state.columns, [slot]: { ...column, slow: true } } } : state;
};

const keepClean = (state: State): Pick<State, 'columns' | 'picked'> => {
  const clean = state.columns[CLEAN_SLOT];

  return { columns: clean ? { [CLEAN_SLOT]: clean } : {}, picked: state.picked === CLEAN_SLOT ? CLEAN_SLOT : null };
};

const REDUCERS: Reducers = {
  type: (state, { request }) => ({ ...state, request }),
  source: (state, { source }) => ({ ...state, source }),
  options: (state, { open }) => ({ ...state, optionsOpen: open }),
  option: (state, { change }) => ({ ...state, options: { ...state.options, ...change } }),
  submit: (state) => (canSubmit(state) ? toLooks(state) : state),
  column: (state, { slot, column }) => (allowed(state, slot, column) ? inLooks(state, { ...state, columns: { ...state.columns, [slot]: kept(state, slot, column) } }) : state),
  slow: (state, { slot }) => slowed(state, slot),
  imported: (state, { imported }) => inLooks(state, fromImport(state, imported)),
  pick: (state, { slot }) => (state.columns[slot]?.wait === Wait.Ready ? { ...state, picked: slot } : state),
  more: (state) => ({ ...state, ...keepClean(state), round: state.round + 1 }),
  back: (state) => ({ ...state, moment: Moment.Ask, columns: {}, picked: null, imported: null, failure: null }),
  choose: (state) => (chosenLook(state) ? { ...state, moment: Moment.Building, lines: [], done: false, failure: null } : state),
  line: (state, { line }) => ({ ...state, lines: [...state.lines, line] }),
  finished: (state) => ({ ...state, done: true }),
  failed: (state, { reason }) => ({ ...state, failure: reason }),
  revise: (state) => ({ ...state, moment: Moment.Looks, failure: null }),
  problem: (state, { problem }) => ({ ...state, moment: Moment.Ask, columns: {}, picked: null, imported: null, problem })
};

export const reduce = (state: State, action: Action): State => (REDUCERS[action.kind] as (state: State, action: Action) => State)(state, action);
