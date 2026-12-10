import { Browser, opensBrowser } from './args';

export enum NoProject {
  Home = 'home',
  Dashboard = 'dashboard',
  Terminal = 'terminal'
}

export const NO_PROJECT_TIP = 'Tip: cd your-app && npx feega';

export const homeLine = (url: string) => `No project here. Opened Feega → ${url}`;

export const dashboardLine = (url: string) => `Opened the Feega dashboard → ${url}`;

export const isHome = (found: string | null): found is NoProject.Home | NoProject.Dashboard => found === NoProject.Home || found === NoProject.Dashboard;

export type NoProjectContext = { browser: Browser; ci: boolean; interactive: boolean };

export const noProjectRoute = ({ browser, ci, interactive }: NoProjectContext): NoProject => (opensBrowser(browser, interactive) && !ci ? NoProject.Home : NoProject.Terminal);
