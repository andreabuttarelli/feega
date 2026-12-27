import { describe, expect, it } from 'vitest';
import { designSystem } from '@feega/figma-components/fixtures';
import { composioFigma } from './composio-figma';
import { fakeComposio } from './fake-composio';
import { fileDetail, framePictures, projectFiles } from './figma-designs';

const TEAM = 'org-1';
const OTHER = 'org-2';
const KEY = 'AbC123xyz';
const PROJECT = '555';
const NOT_CONNECTED = 409;

const world = () => ({
  connectedOrgs: [TEAM],
  files: { [KEY]: designSystem() },
  projects: { [PROJECT]: { files: [{ key: KEY, name: 'Leads landing', thumbnail_url: 'http://figma.test/t.png', last_modified: '2026-12-01T10:00:00Z' }] } },
  frames: { '1:2': 'http://figma.test/frame.png' }
});

const portOf = () => composioFigma({ apiKey: 'k', fetcher: fakeComposio(world()).fetcher });

describe('the design reads of a team', () => {
  it('lists the files of a project with their pictures', async () => {
    expect(await projectFiles(portOf(), TEAM, PROJECT)).toEqual([{ key: KEY, name: 'Leads landing', thumbnail: 'http://figma.test/t.png', modified: '2026-12-01T10:00:00Z' }]);
  });

  it('lists the pages and frames of a file', async () => {
    const detail = await fileDetail(portOf(), TEAM, KEY);

    expect(detail.key).toBe(KEY);
    expect(detail.pages.length).toBeGreaterThan(0);
  });

  it('gives the picture of a frame and null for a frame with none', async () => {
    expect(await framePictures(portOf(), TEAM, KEY, ['1:2', '9:9'])).toEqual({ '1:2': 'http://figma.test/frame.png', '9:9': null });
  });

  it('does not let another team list the files', async () => {
    await expect(projectFiles(portOf(), OTHER, PROJECT)).rejects.toMatchObject({ status: NOT_CONNECTED });
  });

  it('does not let another team read a file', async () => {
    await expect(fileDetail(portOf(), OTHER, KEY)).rejects.toMatchObject({ status: NOT_CONNECTED });
  });

  it('does not let another team see the pictures', async () => {
    await expect(framePictures(portOf(), OTHER, KEY, ['1:2'])).rejects.toMatchObject({ status: NOT_CONNECTED });
  });
});
