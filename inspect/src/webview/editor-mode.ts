import { Tab } from './tabs';

export enum EditorMode {
  Design = 'design',
  Cms = 'cms'
}

export const DEFAULT_EDITOR_MODE = EditorMode.Design;

export const EDITOR_MODE_LABEL: Record<EditorMode, string> = {
  [EditorMode.Design]: 'Design',
  [EditorMode.Cms]: 'CMS'
};

const TABS: Record<EditorMode, Tab[]> = {
  [EditorMode.Design]: [Tab.Ai, Tab.Properties, Tab.Tokens, Tab.Seo, Tab.Changes],
  [EditorMode.Cms]: [Tab.Ai]
};

const SAVED_BEFORE_CMS: Record<string, EditorMode> = { content: EditorMode.Cms, data: EditorMode.Cms };

export const tabsOfMode = (mode: EditorMode): Tab[] => TABS[mode];

export const editorModeOf = (saved: string | undefined): EditorMode => Object.values(EditorMode).find((m) => m === saved) ?? (saved !== undefined && Object.hasOwn(SAVED_BEFORE_CMS, saved) ? SAVED_BEFORE_CMS[saved] : DEFAULT_EDITOR_MODE);

export enum SwitchMode {
  Design = 'design',
  Flows = 'flows',
  Cms = 'cms'
}

export const SWITCH_LABEL: Record<SwitchMode, string> = {
  [SwitchMode.Design]: 'Design',
  [SwitchMode.Flows]: 'Flows',
  [SwitchMode.Cms]: 'CMS'
};

export const SWITCH_SHOWN: SwitchMode[] = [SwitchMode.Design, SwitchMode.Flows, SwitchMode.Cms];

const SWITCH_OF: Record<EditorMode, SwitchMode> = { [EditorMode.Design]: SwitchMode.Design, [EditorMode.Cms]: SwitchMode.Cms };

export const switchOf = (mode: EditorMode, flowsShown: boolean): SwitchMode => (flowsShown ? SwitchMode.Flows : SWITCH_OF[mode]);

export const EDITOR_OF: Record<Exclude<SwitchMode, SwitchMode.Flows>, EditorMode> = { [SwitchMode.Design]: EditorMode.Design, [SwitchMode.Cms]: EditorMode.Cms };

const FLOWS_TABS = [Tab.Ai, Tab.Agents, Tab.Changes];

const SWITCH_TABS: Record<SwitchMode, Tab[]> = {
  [SwitchMode.Design]: TABS[EditorMode.Design],
  [SwitchMode.Flows]: FLOWS_TABS,
  [SwitchMode.Cms]: TABS[EditorMode.Cms]
};

export const tabsOfSwitch = (mode: EditorMode, flowsShown: boolean): Tab[] => SWITCH_TABS[switchOf(mode, flowsShown)];

export const modeOn = (mode: SwitchMode, editor: EditorMode, flowsShown: boolean): boolean => switchOf(editor, flowsShown) === mode;
