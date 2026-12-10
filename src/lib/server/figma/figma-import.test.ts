import { describe, expect, it } from 'vitest';
import { FigmaPortError, type FigmaPort } from './port';
import { STYLES_FIXTURE, VARIABLES_FIXTURE } from './fixtures';
import { ImportOutcome, importTokens, VARIABLES_NOTE } from './figma-import';

const portOf = (over: Partial<FigmaPort> = {}): FigmaPort => ({
  connection: async () => ({ connectedBy: 'Ada' }),
  startConnect: async () => ({ redirectUrl: 'https://connect.example/x' }),
  disconnect: async () => {},
  extractStyles: async () => STYLES_FIXTURE,
  localVariables: async () => VARIABLES_FIXTURE,
  ...over
});

const FILE = 'AbC123xyz';

describe('importTokens', () => {
  it('merges variables over styles when the file has variables', async () => {
    const out = await importTokens(portOf(), 'org-a', FILE);

    expect(out.outcome).toBe(ImportOutcome.Variables);
    expect(out.note).toBeUndefined();
    expect(out.tokens.map((t) => t.name)).toEqual(expect.arrayContaining(['--color-primary-500', '--color-surface', '--radius-lg']));
  });

  for (const status of [400, 403]) {
    it(`falls back to styles and says why when variables answer ${status}`, async () => {
      const port = portOf({ localVariables: async () => { throw new FigmaPortError('no', status); } });

      const out = await importTokens(port, 'org-a', FILE);

      expect(out.outcome).toBe(ImportOutcome.Styles);
      expect(out.note).toBe(VARIABLES_NOTE);
      expect(out.tokens.length).toBeGreaterThan(0);
    });
  }

  it('lets a styles failure through', async () => {
    const port = portOf({ extractStyles: async () => { throw new FigmaPortError('not found', 404); } });

    await expect(importTokens(port, 'org-a', FILE)).rejects.toMatchObject({ status: 404 });
  });

  it('asks the connection of the org it was given', async () => {
    const asked: string[] = [];

    await importTokens(portOf({ extractStyles: async (org) => { asked.push(org); return STYLES_FIXTURE; } }), 'org-b', FILE);

    expect(asked).toEqual(['org-b']);
  });
});
