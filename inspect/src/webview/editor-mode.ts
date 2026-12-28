import { Tab } from './tabs';
import { ViewKind } from './views';

export enum EditorMode {
  Design = 'design',
  Flows = 'flows',
  Boards = 'boards',
  DesignSystem = 'design-system',
  Data = 'data',
  Cms = 'cms',
  Changes = 'changes',
  Designs = 'designs'
}

export const DEFAULT_EDITOR_MODE = EditorMode.Design;

const SAVED_AS: Record<string, EditorMode> = { content: EditorMode.Cms };

export const editorModeOf = (saved: string | undefined): EditorMode => (saved !== undefined && Object.hasOwn(SAVED_AS, saved) ? SAVED_AS[saved] : Object.values(EditorMode).find((m) => m === saved) ?? DEFAULT_EDITOR_MODE);

export enum SwitchMode {
  Design = 'design',
  Flows = 'flows',
  Boards = 'boards',
  DesignSystem = 'design-system',
  Data = 'data',
  Cms = 'cms',
  Changes = 'changes',
  Designs = 'designs'
}

export enum RailIcon {
  Design = 'design',
  Flows = 'flows',
  Boards = 'boards',
  DesignSystem = 'design-system',
  Data = 'data',
  Cms = 'cms',
  Changes = 'changes',
  Designs = 'designs'
}

export enum LeftPanel {
  Editor = 'editor',
  Collections = 'collections',
  Tables = 'tables',
  Flows = 'flows',
  Boards = 'boards',
  Changes = 'changes',
  None = 'none'
}

export enum RightPanel {
  Style = 'style',
  Preview = 'preview',
  None = 'none'
}

export enum Centre {
  Page = 'page',
  Cms = 'cms',
  Data = 'data',
  DesignSystem = 'design-system',
  Designs = 'designs'
}

export enum ViewRole {
  Main = 'main',
  Preview = 'preview',
  Hidden = 'hidden'
}

export enum WhereField {
  Page = 'page',
  Collection = 'collection',
  Entry = 'entry',
  Frame = 'frame',
  Device = 'device',
  Persona = 'persona',
  Diagram = 'diagram'
}

export enum TopBar {
  Full = 'full',
  Git = 'git'
}

type ModeSpec = { topBar: TopBar; where: WhereField[]; label: string; icon: RailIcon; lands: ViewKind; left: LeftPanel; centre: Centre; view: ViewRole; right: RightPanel; rightAside: boolean; tabs: Tab[]; boards: boolean; shortcut?: string; tip?: string; released: boolean };

export const tipOf = (mode: SwitchMode): string => MODES[mode].tip ?? MODES[mode].label;

export const MODES: Record<SwitchMode, ModeSpec> = {
  [SwitchMode.Design]: { topBar: TopBar.Full, where: [WhereField.Page], label: 'Editor', icon: RailIcon.Design, lands: ViewKind.PagesCanvas, left: LeftPanel.Editor, centre: Centre.Page, view: ViewRole.Main, right: RightPanel.Style, rightAside: true, tabs: [Tab.Properties], boards: false, released: true },
  [SwitchMode.Flows]: { topBar: TopBar.Full, where: [WhereField.Frame, WhereField.Device], label: 'Flows', icon: RailIcon.Flows, lands: ViewKind.PagesCanvas, left: LeftPanel.Flows, centre: Centre.Page, view: ViewRole.Main, right: RightPanel.Style, rightAside: true, tabs: [Tab.Properties], boards: false, shortcut: 'G', tip: 'Flows', released: true },
  [SwitchMode.Boards]: { topBar: TopBar.Full, where: [WhereField.Frame], label: 'Boards', icon: RailIcon.Boards, lands: ViewKind.PagesCanvas, left: LeftPanel.Boards, centre: Centre.Page, view: ViewRole.Main, right: RightPanel.Style, rightAside: true, tabs: [Tab.Properties], boards: true, tip: 'Boards', released: true },
  [SwitchMode.DesignSystem]: { topBar: TopBar.Git, where: [], label: 'Design system', icon: RailIcon.DesignSystem, lands: ViewKind.Editor, left: LeftPanel.None, centre: Centre.DesignSystem, view: ViewRole.Hidden, right: RightPanel.None, rightAside: false, tabs: [], boards: false, released: true },
  [SwitchMode.Data]: { topBar: TopBar.Git, where: [WhereField.Collection], label: 'Data', icon: RailIcon.Data, lands: ViewKind.Editor, left: LeftPanel.Tables, centre: Centre.Data, view: ViewRole.Hidden, right: RightPanel.None, rightAside: false, tabs: [], boards: false, released: true },
  [SwitchMode.Cms]: { topBar: TopBar.Full, where: [WhereField.Collection, WhereField.Entry], label: 'CMS', icon: RailIcon.Cms, lands: ViewKind.Editor, left: LeftPanel.Collections, centre: Centre.Cms, view: ViewRole.Preview, right: RightPanel.Preview, rightAside: false, tabs: [], boards: false, released: false },
  [SwitchMode.Changes]: { topBar: TopBar.Full, where: [WhereField.Page], label: 'Changes', icon: RailIcon.Changes, lands: ViewKind.Editor, left: LeftPanel.Changes, centre: Centre.Page, view: ViewRole.Main, right: RightPanel.Style, rightAside: true, tabs: [Tab.Properties], boards: false, released: false },
  [SwitchMode.Designs]: { topBar: TopBar.Git, where: [], label: 'Designs', icon: RailIcon.Designs, lands: ViewKind.Editor, left: LeftPanel.None, centre: Centre.Designs, view: ViewRole.Hidden, right: RightPanel.None, rightAside: false, tabs: [], boards: false, released: false }
};

export const FRAMELESS_IN_CHAT: ReadonlySet<SwitchMode> = new Set([SwitchMode.Changes, SwitchMode.Data, SwitchMode.Designs]);

export const SWITCH_LABEL: Record<SwitchMode, string> = Object.fromEntries(Object.entries(MODES).map(([mode, spec]) => [mode, spec.label])) as Record<SwitchMode, string>;

export const SWITCH_SHOWN: SwitchMode[] = Object.values(SwitchMode).filter((mode) => MODES[mode].released);

const SWITCH_OF: Record<EditorMode, SwitchMode> = { [EditorMode.Design]: SwitchMode.Design, [EditorMode.DesignSystem]: SwitchMode.DesignSystem, [EditorMode.Flows]: SwitchMode.Flows, [EditorMode.Boards]: SwitchMode.Boards, [EditorMode.Data]: SwitchMode.Data, [EditorMode.Cms]: SwitchMode.Cms, [EditorMode.Changes]: SwitchMode.Changes, [EditorMode.Designs]: SwitchMode.Designs };

export const showsBoard = (mode: EditorMode): boolean => MODES[switchOf(mode)].boards;

export const boardUpAt = (mode: EditorMode, open: string | null): boolean => open !== null && showsBoard(mode);

export const switchOf = (mode: EditorMode): SwitchMode => SWITCH_OF[mode];

export const EDITOR_OF: Record<SwitchMode, EditorMode> = { [SwitchMode.Design]: EditorMode.Design, [SwitchMode.DesignSystem]: EditorMode.DesignSystem, [SwitchMode.Flows]: EditorMode.Flows, [SwitchMode.Boards]: EditorMode.Boards, [SwitchMode.Data]: EditorMode.Data, [SwitchMode.Cms]: EditorMode.Cms, [SwitchMode.Changes]: EditorMode.Changes, [SwitchMode.Designs]: EditorMode.Designs };

const MODE_AFTER_VIEW: Record<ViewKind, (mode: EditorMode, paged: boolean) => EditorMode> = {
  [ViewKind.Editor]: (mode) => (mode === EditorMode.Flows ? EditorMode.Design : mode),
  [ViewKind.PagesCanvas]: (mode, paged) => (paged ? EditorMode.Design : mode === EditorMode.Boards ? EditorMode.Boards : EditorMode.Flows),
  [ViewKind.ComponentsCanvas]: () => EditorMode.Design,
  [ViewKind.Focus]: () => EditorMode.Design
};

export const landingOfPick = (next: SwitchMode, paged: string | null, current: string): string | null => (next === SwitchMode.Design ? (paged ?? current) : null);

export const modeAfterView = (view: ViewKind, mode: EditorMode, paged = false): EditorMode => MODE_AFTER_VIEW[view](mode, paged);

export const tabsOfSwitch = (mode: EditorMode): Tab[] => MODES[switchOf(mode)].tabs;

export enum Door {
  Editor = 'editor',
  Flows = 'flows',
  Boards = 'boards',
  Board = 'board',
  Flow = 'flow',
  DesignSystem = 'design-system',
  Data = 'data'
}

type Here = { place: EditorMode; board: string | null };

const DOOR_PLACE: Record<Door, EditorMode> = {
  [Door.Editor]: EditorMode.Design,
  [Door.Flows]: EditorMode.Flows,
  [Door.Boards]: EditorMode.Boards,
  [Door.Board]: EditorMode.Boards,
  [Door.Flow]: EditorMode.Flows,
  [Door.DesignSystem]: EditorMode.DesignSystem,
  [Door.Data]: EditorMode.Data
};

export const placeAfter = (entry: Door, _here: Here): EditorMode => DOOR_PLACE[entry];

export const savedPlace = (saved: EditorMode, board: string | null): EditorMode => (saved === EditorMode.Flows && board !== null ? EditorMode.Boards : saved);
