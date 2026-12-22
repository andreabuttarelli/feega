import { describe, expect, it } from 'vitest';
import { MOST_APPS, appClues } from './app-clues';
import { setupBrief } from './brief';
import { Goal, StepId, foundLine, goalsFor, stepsFor, unfinishedLine, type Facts } from './welcome';

const facts = (change: Partial<Facts> = {}): Facts => ({ framework: 'SvelteKit', pages: ['/', '/pricing', '/about'], components: [{ name: 'Button', file: 'src/Button.svelte' }], colours: ['--brand #ff5100'], fonts: ['Inter'], dataFiles: [], running: true, ...change });

describe('the first question', () => {
  it('says only what was found', () => {
    expect(foundLine(facts())).toBe('I found a SvelteKit project with 3 pages and 1 component.');
    expect(foundLine(facts({ pages: ['/'] }))).toBe('I found a SvelteKit project with 1 component.');
    expect(foundLine(facts({ framework: null, pages: [], components: [] }))).toBe('I see your project, with no pages yet.');
  });

  it('offers no page work without pages, and no map while the app is down', () => {
    expect(goalsFor(facts({ pages: [], components: [] }))).toEqual([Goal.Boards, Goal.Data, Goal.View]);
    expect(goalsFor(facts({ running: false }))).not.toContain(Goal.Paths);
  });

  it('still offers the editor and a map when the routes live in code Feega does not list', () => {
    expect(goalsFor(facts({ pages: [] }))).toEqual(expect.arrayContaining([Goal.Interface, Goal.Paths]));
  });
});

describe('the consent', () => {
  it('lists each step with the folder it writes', () => {
    const steps = stepsFor([Goal.Interface, Goal.Boards, Goal.Paths], facts(), '');

    expect(steps.map(({ id, folder }) => [id, folder])).toEqual([
      [StepId.Flows, '.feega/flows/'],
      [StepId.Board, '.feega/boards/']
    ]);
    expect(steps[0].label).toBe('Map 2 main paths in Flows');
  });

  it('leaves out a view nobody described', () => {
    expect(stepsFor([Goal.View], facts(), '  ')).toEqual([]);
  });

  it('gives the agent only the steps the person kept', () => {
    const brief = setupBrief(stepsFor([Goal.Boards], facts(), ''), facts(), '');

    expect(brief).toContain('.feega/boards/');
    expect(brief).not.toContain('feega_flow_save');
  });
});

describe('a later opening', () => {
  it('names what is missing in one line, or says nothing', () => {
    expect(unfinishedLine({ [StepId.Flows]: 2 })).toBe('2 flows are missing. Shall I finish?');
    expect(unfinishedLine({ [StepId.Flows]: 0 })).toBeNull();
  });
});

describe('the apps offered', () => {
  it('offers none without a clue in the project', () => {
    expect(appClues({ remote: '', branches: ['main'], packages: ['react'], docs: '' })).toEqual([]);
  });

  it('offers a few at most, each with its clue', () => {
    const found = appClues({ remote: 'git@github.com:a/b.git', branches: ['ana/fea-12-login'], packages: ['posthog-js', '@figma/code-connect'], docs: 'https://www.notion.so/x' });

    expect(found).toHaveLength(MOST_APPS);
    expect(found[0]).toEqual({ toolkit: 'linear', label: 'Linear', why: 'The branch ana/fea-12-login looks like a Linear issue' });
  });
});
