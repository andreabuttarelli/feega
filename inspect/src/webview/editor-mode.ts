import { Tab } from './tabs';
import { ViewKind } from './views';

export enum EditorMode {
  Design = 'design',
  DesignSystem = 'design-system',
  Flows = 'flows',
  Cms = 'cms',
  Personas = 'personas',
  Changes = 'changes'
}

export const DEFAULT_EDITOR_MODE = EditorMode.Design;

const SAVED_AS: Record<string, EditorMode> = { content: EditorMode.Cms, data: EditorMode.Cms, [EditorMode.Flows]: EditorMode.Design };

export const editorModeOf = (saved: string | undefined): EditorMode => (saved !== undefined && Object.hasOwn(SAVED_AS, saved) ? SAVED_AS[saved] : Object.values(EditorMode).find((m) => m === saved) ?? DEFAULT_EDITOR_MODE);

export enum SwitchMode {
  Design = 'design',
  DesignSystem = 'design-system',
  Flows = 'flows',
  Cms = 'cms',
  Personas = 'personas',
  Changes = 'changes'
}

export enum RailIcon {
  Design = 'design',
  DesignSystem = 'design-system',
  Flows = 'flows',
  Cms = 'cms',
  Personas = 'personas',
  Changes = 'changes'
}

export enum LeftPanel {
  Editor = 'editor',
  Flows = 'flows',
  Collections = 'collections',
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
  DesignSystem = 'design-system',
  Personas = 'personas'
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
  Persona = 'persona'
}

export enum TopBar {
  Full = 'full',
  Git = 'git'
}

type ModeSpec = { topBar: TopBar; where: WhereField[]; label: string; icon: RailIcon; lands: ViewKind; left: LeftPanel; centre: Centre; view: ViewRole; right: RightPanel; rightAside: boolean; tabs: Tab[]; shortcut?: string; released: boolean };

export const MODES: Record<SwitchMode, ModeSpec> = {
  [SwitchMode.Design]: { topBar: TopBar.Full, where: [WhereField.Page], label: 'Design', icon: RailIcon.Design, lands: ViewKind.Editor, left: LeftPanel.Editor, centre: Centre.Page, view: ViewRole.Main, right: RightPanel.Style, rightAside: true, tabs: [Tab.Properties], released: true },
  [SwitchMode.DesignSystem]: { topBar: TopBar.Git, where: [], label: 'Design system', icon: RailIcon.DesignSystem, lands: ViewKind.Editor, left: LeftPanel.None, centre: Centre.DesignSystem, view: ViewRole.Hidden, right: RightPanel.None, rightAside: false, tabs: [], released: true },
  [SwitchMode.Flows]: { topBar: TopBar.Full, where: [WhereField.Frame, WhereField.Device], label: 'Flows', icon: RailIcon.Flows, lands: ViewKind.PagesCanvas, left: LeftPanel.Flows, centre: Centre.Page, view: ViewRole.Main, right: RightPanel.None, rightAside: true, tabs: [], shortcut: 'G', released: true },
  [SwitchMode.Cms]: { topBar: TopBar.Full, where: [WhereField.Collection, WhereField.Entry], label: 'CMS', icon: RailIcon.Cms, lands: ViewKind.Editor, left: LeftPanel.Collections, centre: Centre.Cms, view: ViewRole.Preview, right: RightPanel.Preview, rightAside: false, tabs: [], released: true },
  [SwitchMode.Personas]: { topBar: TopBar.Full, where: [WhereField.Persona], label: 'Personas', icon: RailIcon.Personas, lands: ViewKind.Editor, left: LeftPanel.None, centre: Centre.Personas, view: ViewRole.Hidden, right: RightPanel.None, rightAside: false, tabs: [], released: true },
  [SwitchMode.Changes]: { topBar: TopBar.Full, where: [WhereField.Page], label: 'Changes', icon: RailIcon.Changes, lands: ViewKind.Editor, left: LeftPanel.Changes, centre: Centre.Page, view: ViewRole.Main, right: RightPanel.Style, rightAside: true, tabs: [Tab.Properties], released: false }
};

export const SWITCH_LABEL: Record<SwitchMode, string> = Object.fromEntries(Object.entries(MODES).map(([mode, spec]) => [mode, spec.label])) as Record<SwitchMode, string>;

export const SWITCH_SHOWN: SwitchMode[] = Object.values(SwitchMode).filter((mode) => MODES[mode].released);

const SWITCH_OF: Record<EditorMode, SwitchMode> = { [EditorMode.Design]: SwitchMode.Design, [EditorMode.DesignSystem]: SwitchMode.DesignSystem, [EditorMode.Flows]: SwitchMode.Flows, [EditorMode.Cms]: SwitchMode.Cms, [EditorMode.Personas]: SwitchMode.Personas, [EditorMode.Changes]: SwitchMode.Changes };

export const switchOf = (mode: EditorMode): SwitchMode => SWITCH_OF[mode];

export const EDITOR_OF: Record<SwitchMode, EditorMode> = { [SwitchMode.Design]: EditorMode.Design, [SwitchMode.DesignSystem]: EditorMode.DesignSystem, [SwitchMode.Flows]: EditorMode.Flows, [SwitchMode.Cms]: EditorMode.Cms, [SwitchMode.Personas]: EditorMode.Personas, [SwitchMode.Changes]: EditorMode.Changes };

const MODE_AFTER_VIEW: Record<ViewKind, (mode: EditorMode) => EditorMode> = {
  [ViewKind.Editor]: (mode) => (mode === EditorMode.Flows ? EditorMode.Design : mode),
  [ViewKind.PagesCanvas]: () => EditorMode.Flows,
  [ViewKind.ComponentsCanvas]: () => EditorMode.Design,
  [ViewKind.Focus]: () => EditorMode.Design
};

export const modeAfterView = (view: ViewKind, mode: EditorMode): EditorMode => MODE_AFTER_VIEW[view](mode);

export const tabsOfSwitch = (mode: EditorMode): Tab[] => MODES[switchOf(mode)].tabs;
