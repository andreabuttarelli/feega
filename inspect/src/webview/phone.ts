export const PHONE_MAX_PX = 600;
export const PHONE_SIDEWAYS_MAX_HEIGHT_PX = 500;
export const SHEET_DRAG_PX = 80;

export enum Layout {
  Phone = 'phone',
  Desktop = 'desktop'
}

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
  Carry = 'carry'
}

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

export const layoutOf = ({ width, height, coarse }: Screen) => {
  if (width <= 0) {
    return Layout.Desktop;
  }
  if (width <= PHONE_MAX_PX) {
    return Layout.Phone;
  }

  return coarse && height <= PHONE_SIDEWAYS_MAX_HEIGHT_PX ? Layout.Phone : Layout.Desktop;
};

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

export const openSheet = (stack: SheetKind[], kind: SheetKind) => (stack.at(-1) === kind ? stack : [...stack.filter((one) => one !== kind), kind]);

export const closeTop = (stack: SheetKind[]) => stack.slice(0, -1);

export const sheetAfterDrag = (dy: number) => (dy > SHEET_DRAG_PX ? Sheet.Closed : Sheet.Open);
