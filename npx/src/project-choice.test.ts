import { describe, expect, it, vi } from 'vitest';
import { Entry, Outcome, Route, detectedOf, entryOutcome, menuOf, routeOf, type Detected } from './project-choice';

const web: Detected = { app: '/w/apps/web', name: 'my-app', framework: 'next', where: './apps/web' };
const docs: Detected = { app: '/w/apps/docs', name: 'docs', framework: 'astro', where: './apps/docs' };

describe('which way npx feega goes once a project is found', () => {
  it.each([
    [Entry.Ask, true, Route.Ask],
    [Entry.Ask, false, Route.Project],
    [Entry.Project, true, Route.Project],
    [Entry.Project, false, Route.Project],
    [Entry.Dashboard, true, Route.Dashboard],
    [Entry.Dashboard, false, Route.Dashboard]
  ])('entry %s, interactive %s -> %s', (entry, interactive, route) => {
    expect(routeOf({ entry, interactive })).toBe(route);
  });
});

describe('the menu', () => {
  it('names the one project, its framework and where it is', () => {
    expect(menuOf([web])).toEqual({ header: 'Found my-app (Next.js) in ./apps/web', options: ['Open my-app', 'Open the Feega dashboard'] });
  });

  it('lists every project of several, then the dashboard', () => {
    expect(menuOf([web, docs])).toEqual({
      header: 'Found 2 projects',
      options: ['Open my-app (Next.js) in ./apps/web', 'Open docs (Astro) in ./apps/docs', 'Open the Feega dashboard']
    });
  });

  it('shows an unknown framework as a plain web app', () => {
    expect(menuOf([{ ...web, framework: 'web app' }]).header).toBe('Found my-app (web app) in ./apps/web');
  });
});

describe('what a choice does', () => {
  const pick = (index: number) => vi.fn(async () => index);

  it('opens the project when it is picked', async () => {
    expect(await entryOutcome({ entry: Entry.Ask, interactive: true, detected: [web], pick: pick(0) })).toEqual({ outcome: Outcome.Project, app: web.app });
  });

  it('opens the project picked among several', async () => {
    expect(await entryOutcome({ entry: Entry.Ask, interactive: true, detected: [web, docs], pick: pick(1) })).toEqual({ outcome: Outcome.Project, app: docs.app });
  });

  it('opens the dashboard when its line is picked', async () => {
    expect(await entryOutcome({ entry: Entry.Ask, interactive: true, detected: [web, docs], pick: pick(2) })).toEqual({ outcome: Outcome.Dashboard });
  });

  it('asks nothing without a terminal and leaves the project to the usual path', async () => {
    const ask = pick(1);

    expect(await entryOutcome({ entry: Entry.Ask, interactive: false, detected: [web], pick: ask })).toEqual({ outcome: Outcome.Default });
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks nothing when a path or --open was given', async () => {
    const ask = pick(1);

    expect(await entryOutcome({ entry: Entry.Project, interactive: true, detected: [web], pick: ask })).toEqual({ outcome: Outcome.Default });
    expect(ask).not.toHaveBeenCalled();
  });

  it('goes to the dashboard on --dashboard without asking', async () => {
    const ask = pick(0);

    expect(await entryOutcome({ entry: Entry.Dashboard, interactive: false, detected: [web], pick: ask })).toEqual({ outcome: Outcome.Dashboard });
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks nothing when no project was found', async () => {
    const ask = pick(0);

    expect(await entryOutcome({ entry: Entry.Ask, interactive: true, detected: [], pick: ask })).toEqual({ outcome: Outcome.Default });
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('what was detected', () => {
  const read = async (dir: string) => (dir === '/w/apps/web' ? '{"name":"my-app","dependencies":{"next":"1"}}' : null);

  it('reads the name and framework, and shows the folder relative to here', async () => {
    expect(await detectedOf('/w', ['/w/apps/web'], read)).toEqual([{ app: '/w/apps/web', name: 'my-app', framework: 'next', where: './apps/web' }]);
  });

  it('falls back to the folder name, and a dot for here', async () => {
    expect(await detectedOf('/w', ['/w'], async () => '{}')).toEqual([{ app: '/w', name: 'w', framework: 'web app', where: '.' }]);
  });
});
