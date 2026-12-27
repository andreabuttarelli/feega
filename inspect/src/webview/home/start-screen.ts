export enum StartAct {
  Folder = 'folder',
  Project = 'project',
  Device = 'device',
  Cloud = 'cloud'
}

export type StartAction = { id: StartAct; label: string; primary: boolean };

export type StartScreen = { title: string; line: string; actions: StartAction[] };

export const DESKTOP_START: StartScreen = {
  title: 'design in any folder',
  line: 'an empty one, or the one with your app.',
  actions: [
    { id: StartAct.Folder, label: 'open a folder', primary: true },
    { id: StartAct.Project, label: 'new project', primary: false }
  ]
};
