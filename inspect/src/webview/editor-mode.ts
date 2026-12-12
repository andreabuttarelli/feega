import { Tab } from './tabs';

export enum EditorMode {
  Design = 'design',
  Cms = 'cms',
  Agents = 'agents',
  Personas = 'personas',
  Seo = 'seo',
  Changes = 'changes'
}

export const DEFAULT_EDITOR_MODE = EditorMode.Design;

const SAVED_BEFORE_CMS: Record<string, EditorMode> = { content: EditorMode.Cms, data: EditorMode.Cms };

export const editorModeOf = (saved: string | undefined): EditorMode => Object.values(EditorMode).find((m) => m === saved) ?? (saved !== undefined && Object.hasOwn(SAVED_BEFORE_CMS, saved) ? SAVED_BEFORE_CMS[saved] : DEFAULT_EDITOR_MODE);

export enum SwitchMode {
  Design = 'design',
  Flows = 'flows',
  Cms = 'cms',
  Agents = 'agents',
  Personas = 'personas',
  Seo = 'seo',
  Changes = 'changes'
}

export enum RailIcon {
  Design = 'design',
  Flows = 'flows',
  Cms = 'cms',
  Agents = 'agents',
  Personas = 'personas',
  Seo = 'seo',
  Changes = 'changes'
}

export enum LeftPanel {
  Editor = 'editor',
  Flows = 'flows',
  Collections = 'collections',
  Tests = 'tests',
  Seo = 'seo',
  Changes = 'changes',
  None = 'none'
}

export enum RightPanel {
  Style = 'style',
  Preview = 'preview',
  None = 'none'
}

type ModeSpec = { label: string; icon: RailIcon; left: LeftPanel; right: RightPanel; tabs: Tab[]; shortcut?: string; released: boolean };

export const MODES: Record<SwitchMode, ModeSpec> = {
  [SwitchMode.Design]: { label: 'Design', icon: RailIcon.Design, left: LeftPanel.Editor, right: RightPanel.Style, tabs: [Tab.Properties], released: true },
  [SwitchMode.Flows]: { label: 'Flows', icon: RailIcon.Flows, left: LeftPanel.Flows, right: RightPanel.None, tabs: [], shortcut: 'G', released: true },
  [SwitchMode.Cms]: { label: 'CMS', icon: RailIcon.Cms, left: LeftPanel.Collections, right: RightPanel.Preview, tabs: [], released: true },
  [SwitchMode.Agents]: { label: 'Agents', icon: RailIcon.Agents, left: LeftPanel.Tests, right: RightPanel.None, tabs: [], released: true },
  [SwitchMode.Personas]: { label: 'Personas', icon: RailIcon.Personas, left: LeftPanel.None, right: RightPanel.None, tabs: [], released: true },
  [SwitchMode.Seo]: { label: 'SEO', icon: RailIcon.Seo, left: LeftPanel.Seo, right: RightPanel.Style, tabs: [Tab.Properties], released: true },
  [SwitchMode.Changes]: { label: 'Changes', icon: RailIcon.Changes, left: LeftPanel.Changes, right: RightPanel.Style, tabs: [Tab.Properties], released: true }
};

export const SWITCH_LABEL: Record<SwitchMode, string> = Object.fromEntries(Object.entries(MODES).map(([mode, spec]) => [mode, spec.label])) as Record<SwitchMode, string>;

export const SWITCH_SHOWN: SwitchMode[] = Object.values(SwitchMode).filter((mode) => MODES[mode].released);

const SWITCH_OF: Record<EditorMode, SwitchMode> = { [EditorMode.Design]: SwitchMode.Design, [EditorMode.Cms]: SwitchMode.Cms, [EditorMode.Agents]: SwitchMode.Agents, [EditorMode.Personas]: SwitchMode.Personas, [EditorMode.Seo]: SwitchMode.Seo, [EditorMode.Changes]: SwitchMode.Changes };

export const switchOf = (mode: EditorMode, flowsShown: boolean): SwitchMode => (flowsShown ? SwitchMode.Flows : SWITCH_OF[mode]);

export const EDITOR_OF: Partial<Record<SwitchMode, EditorMode>> = { [SwitchMode.Design]: EditorMode.Design, [SwitchMode.Cms]: EditorMode.Cms, [SwitchMode.Agents]: EditorMode.Agents, [SwitchMode.Personas]: EditorMode.Personas, [SwitchMode.Seo]: EditorMode.Seo, [SwitchMode.Changes]: EditorMode.Changes };

export const tabsOfSwitch = (mode: EditorMode, flowsShown: boolean): Tab[] => MODES[switchOf(mode, flowsShown)].tabs;

export const panelsOf = (mode: EditorMode, flowsShown: boolean) => MODES[switchOf(mode, flowsShown)];

export const modeOn = (mode: SwitchMode, editor: EditorMode, flowsShown: boolean): boolean => switchOf(editor, flowsShown) === mode;
