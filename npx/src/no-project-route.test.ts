import { describe, expect, it } from 'vitest';
import { Browser } from './args';
import { NO_PROJECT_TIP, NoProject, dashboardLine, homeLine, isHome, noProjectRoute } from './no-project-route';

describe('what npx feega does where there is no project', () => {
  it('opens the home in the browser by default', () => {
    expect(noProjectRoute({ browser: Browser.Open, ci: false, interactive: true })).toBe(NoProject.Home);
  });

  it('keeps to the terminal when the browser must stay closed', () => {
    expect(noProjectRoute({ browser: Browser.Stay, ci: false, interactive: true })).toBe(NoProject.Terminal);
  });

  it('keeps to the terminal in CI', () => {
    expect(noProjectRoute({ browser: Browser.Open, ci: true, interactive: true })).toBe(NoProject.Terminal);
  });

  it('keeps to the terminal without one', () => {
    expect(noProjectRoute({ browser: Browser.Open, ci: false, interactive: false })).toBe(NoProject.Terminal);
  });

  it('prints one line with the address and a tip to run it from an app', () => {
    expect(homeLine('http://127.0.0.1:4801/')).toBe('No project here. Opened Feega → http://127.0.0.1:4801/');
    expect(NO_PROJECT_TIP).toBe('Tip: cd your-app && npx feega');
  });

  it('says the dashboard was opened when a project was there to open instead', () => {
    expect(dashboardLine('http://127.0.0.1:4801/')).toBe('Opened the Feega dashboard → http://127.0.0.1:4801/');
  });

  it('knows which routes serve the home', () => {
    expect(isHome(NoProject.Home)).toBe(true);
    expect(isHome(NoProject.Dashboard)).toBe(true);
    expect(isHome('/work/app')).toBe(false);
    expect(isHome(null)).toBe(false);
  });
});
