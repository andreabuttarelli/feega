import { CHAT_DEFAULT_PX, CHAT_EDIT_PX, CHAT_SLIM_PX, ColumnWidth, SideTab } from './chat-layout';

export enum Zone {
  Rail = 'rail',
  Column = 'column',
  Tabs = 'tabs',
  Stage = 'stage',
  Pill = 'pill'
}

export enum Piece {
  Projects = 'projects',
  Chat = 'chat',
  Views = 'views',
  Share = 'share',
  Publish = 'publish',
  Widen = 'widen',
  Page = 'page',
  Work = 'work',
  Layers = 'layers',
  Hand = 'hand',
  Edit = 'edit',
  Interact = 'interact',
  Outline = 'outline',
  Insert = 'insert',
  Undo = 'undo',
  Redo = 'redo',
  Play = 'play',
  Comments = 'comments',
  Language = 'language',
  More = 'more'
}

type PieceRule = { zone: Zone; canHide: boolean };

export const PIECES: Record<Piece, PieceRule> = {
  [Piece.Projects]: { zone: Zone.Rail, canHide: true },
  [Piece.Chat]: { zone: Zone.Column, canHide: false },
  [Piece.Views]: { zone: Zone.Tabs, canHide: true },
  [Piece.Share]: { zone: Zone.Tabs, canHide: true },
  [Piece.Publish]: { zone: Zone.Tabs, canHide: true },
  [Piece.Widen]: { zone: Zone.Tabs, canHide: true },
  [Piece.Page]: { zone: Zone.Stage, canHide: false },
  [Piece.Work]: { zone: Zone.Stage, canHide: false },
  [Piece.Layers]: { zone: Zone.Stage, canHide: true },
  [Piece.Hand]: { zone: Zone.Pill, canHide: true },
  [Piece.Edit]: { zone: Zone.Pill, canHide: true },
  [Piece.Interact]: { zone: Zone.Pill, canHide: true },
  [Piece.Outline]: { zone: Zone.Pill, canHide: true },
  [Piece.Insert]: { zone: Zone.Pill, canHide: true },
  [Piece.Undo]: { zone: Zone.Pill, canHide: false },
  [Piece.Redo]: { zone: Zone.Pill, canHide: true },
  [Piece.Play]: { zone: Zone.Pill, canHide: true },
  [Piece.Comments]: { zone: Zone.Pill, canHide: true },
  [Piece.Language]: { zone: Zone.Pill, canHide: true },
  [Piece.More]: { zone: Zone.Pill, canHide: false }
};

export type ShellPlan = { zones: Record<Zone, Piece[]>; tabs: SideTab[]; widths: Record<ColumnWidth, number> };

export const SHELL: ShellPlan = {
  zones: {
    [Zone.Rail]: [Piece.Projects],
    [Zone.Column]: [Piece.Chat],
    [Zone.Tabs]: [Piece.Views, Piece.Share, Piece.Publish, Piece.Widen],
    [Zone.Stage]: [Piece.Page, Piece.Work, Piece.Layers],
    [Zone.Pill]: [Piece.Hand, Piece.Edit, Piece.Interact, Piece.Outline, Piece.Insert, Piece.Undo, Piece.Redo, Piece.Play, Piece.Comments, Piece.Language, Piece.More]
  },
  tabs: [SideTab.Page],
  widths: { [ColumnWidth.Wanted]: CHAT_DEFAULT_PX, [ColumnWidth.Editing]: CHAT_EDIT_PX, [ColumnWidth.Slim]: CHAT_SLIM_PX }
};

const listOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : []);

const known = (id: string, zone: Zone): id is Piece => PIECES[id as Piece]?.zone === zone;

function zoneOf(asked: unknown, zone: Zone): Piece[] {
  if (!Array.isArray(asked)) {
    return SHELL.zones[zone];
  }
  const kept = [...new Set(listOf(asked))].filter((id): id is Piece => known(id, zone));

  return [...kept, ...SHELL.zones[zone].filter((id) => !PIECES[id].canHide && !kept.includes(id))];
}

export function shellPlanOf(asked: { zones?: Partial<Record<Zone, unknown>>; tabs?: unknown; widths?: Partial<Record<ColumnWidth, unknown>> }): ShellPlan {
  const tabs = listOf(asked.tabs).filter((id): id is SideTab => Object.values(SideTab).includes(id as SideTab));
  const px = (width: ColumnWidth) => (typeof asked.widths?.[width] === 'number' ? asked.widths[width] : SHELL.widths[width]);

  return {
    zones: Object.fromEntries(Object.values(Zone).map((zone) => [zone, zoneOf(asked.zones?.[zone], zone)])) as Record<Zone, Piece[]>,
    tabs: tabs.length > 0 ? tabs : SHELL.tabs,
    widths: Object.fromEntries(Object.values(ColumnWidth).map((width) => [width, px(width)])) as Record<ColumnWidth, number>
  };
}
