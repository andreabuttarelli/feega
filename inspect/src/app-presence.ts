export enum AppPresence {
  None = 'none',
  Down = 'down',
  Running = 'running'
}

export enum Pages {
  Hidden = 'hidden',
  Shown = 'shown'
}

const PAGES: Record<AppPresence, Pages> = {
  [AppPresence.None]: Pages.Hidden,
  [AppPresence.Down]: Pages.Shown,
  [AppPresence.Running]: Pages.Shown
};

export const showsPages = (presence: AppPresence): boolean => PAGES[presence] === Pages.Shown;
