import { PHONE_MAX_PX, PHONE_SIDEWAYS_MAX_HEIGHT_PX, Pointer, ShellLayout as Layout, shellLayoutOf } from '../../../packages/desktop-ui/src/shell';

export { Layout, PHONE_MAX_PX, PHONE_SIDEWAYS_MAX_HEIGHT_PX };
export const SHEET_DRAG_PX = 80;

export enum Sheet {
  Open = 'open',
  Closed = 'closed'
}

export enum NavTab {
  Pages = 'pages',
  Boards = 'boards',
  Feego = 'feego',
  Flows = 'flows',
  More = 'more'
}

export enum SheetKind {
  Project = 'project',
  Element = 'element',
  Feego = 'feego',
  More = 'more',
  Add = 'add',
  Carry = 'carry',
  FeegoAgent = 'feego-agent',
  FeegoAdd = 'feego-add'
}

const FEEGO_SHEETS: SheetKind[] = [SheetKind.Feego, SheetKind.FeegoAgent, SheetKind.FeegoAdd];

export const feegoShown = (sheet: SheetKind | null): boolean => sheet !== null && FEEGO_SHEETS.includes(sheet);

export enum SaveLine {
  Saved = 'saved',
  Saving = 'saving',
  NotYet = 'not saved yet',
  Failed = 'not saved'
}

type Screen = { width: number; height: number; coarse: boolean };
type SaveFacts = { problem: boolean; pending: boolean; asking?: boolean };

const HOME = 'home';
const ROUTE_TAIL = /[?#].*$/;
const SLASHES = /^\/+|\/+$/g;

export const layoutOf = ({ width, height, coarse }: Screen) =>
  shellLayoutOf({ width, height, pointer: coarse ? Pointer.Coarse : Pointer.Fine });

export const pageNameOf = (route: string) => route.replace(ROUTE_TAIL, '').replace(SLASHES, '').split('/').join(' / ') || HOME;

export function saveLineOf({ problem, pending, asking }: SaveFacts): SaveLine {
  if (problem) {
    return SaveLine.Failed;
  }
  if (asking) {
    return SaveLine.NotYet;
  }

  return pending ? SaveLine.Saving : SaveLine.Saved;
}

const HEADER_LINES: Record<SaveLine, SaveLine | null> = {
  [SaveLine.Saved]: null,
  [SaveLine.Saving]: null,
  [SaveLine.NotYet]: null,
  [SaveLine.Failed]: SaveLine.Failed
};

export const headerLineOf = (line: SaveLine) => HEADER_LINES[line];

export const openSheet = (stack: SheetKind[], kind: SheetKind) => (stack.at(-1) === kind ? stack : [...stack.filter((one) => one !== kind), kind]);

export const closeTop = (stack: SheetKind[]) => stack.slice(0, -1);

export const sheetAfterDrag = (dy: number) => (dy > SHEET_DRAG_PX ? Sheet.Closed : Sheet.Open);
