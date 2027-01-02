import { desktopShell } from './host';
import { DeskAct, type DeskState, type DeskSummary } from './project-menu';
import { bindRailPort } from './chat-rail.svelte';

export const bridge = desktopShell?.desk;

bindRailPort((change) => {
  if (!bridge) {
    return false;
  }
  bridge.act(DeskAct.ChatRail, JSON.stringify(change));

  return true;
});

export const desk = $state<{ state: DeskState | null }>({ state: null });

export const LIGHTS_WIDTH_PX = 76;
export const OVERLAY_WIDTH_PX = 150;
export const FRAME_ROW_PX = 52;

let started = false;

export const startDesk = () => {
  if (!bridge || started) {
    return;
  }
  started = true;
  void bridge.state().then((state) => (desk.state = state));
  bridge.onState((state) => (desk.state = state));
};

let summary: DeskSummary = { working: false, waiting: 0, editing: false, workingChats: [], waitingChats: [] };
let lastSummary = '';

export const report = (part: Partial<DeskSummary>) => {
  summary = { ...summary, ...part };
  const text = JSON.stringify(summary);
  if (!bridge || text === lastSummary) {
    return;
  }
  lastSummary = text;
  bridge.summary(summary);
};

export const inDesktop = (): boolean => bridge !== undefined;

export const frameClasses = (chatLayout: boolean): string => {
  const state = desk.state;
  if (!bridge || bridge.foldersOnly || !chatLayout) {
    return '';
  }

  return ['desk', state?.platform === 'darwin' ? 'desk-mac' : 'desk-pc', state?.fullScreen ? 'desk-fs' : ''].filter(Boolean).join(' ');
};
