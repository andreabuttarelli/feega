import { composioFigma } from '../../src/lib/server/figma/composio-figma';
import { fakeComposio } from '../../src/lib/server/figma/fake-composio';
import { fileDetail, framePictures, projectFiles } from '../../src/lib/server/figma/figma-designs';
import { fileKeyOf } from '../../src/lib/server/figma/figma-tokens';
import { studioScreens } from '../../packages/figma-components/src/fixtures-screens';
import type { DesignsAnswer } from '../src/messages';
import type { FigmaApi } from '../src/host/figma-import';
import { designsHost } from '../src/host/designs-host';

export const FAKE_FILE = 'Screens555';
export const FAKE_PROJECT = '555';

const TEAM = 'org-1';
const COLOURS = ['#ff5100', '#1f5eff', '#2a2a2a', '#f4f1ea', '#31efb8'];
const measure = (text: string, style: { fontSize?: number; lineHeightPx?: number }) => ({ w: text.length * (style.fontSize ?? 14) * 0.55, h: style.lineHeightPx ?? 20 });

const pictureOf = (colour: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="${colour}"/><rect x="32" y="40" width="200" height="26" rx="6" fill="#fff" opacity=".85"/><rect x="32" y="84" width="140" height="12" rx="6" fill="#fff" opacity=".5"/><rect x="32" y="130" width="100" height="34" rx="17" fill="#fff"/></svg>`)}`;

export async function designsFake(post: (answer: DesignsAnswer) => Promise<void>) {
  const world = {
    files: { [FAKE_FILE]: studioScreens(measure) },
    projects: { [FAKE_PROJECT]: { files: [{ key: FAKE_FILE, name: 'Studio screens', thumbnail_url: pictureOf(COLOURS[0]), last_modified: '2026-12-20T10:00:00Z' }] } },
    frames: {} as Record<string, string>
  };
  const port = composioFigma({ apiKey: 'fake', fetcher: fakeComposio(world).fetcher });
  const detail = await fileDetail(port, TEAM, FAKE_FILE);
  detail.pages.flatMap((page) => page.frames).forEach((frame, at) => (world.frames[frame.id] = pictureOf(COLOURS[at % COLOURS.length])));
  const api = {
    files: async (project: string) => ({ files: await projectFiles(port, TEAM, project) }),
    file: (file: string) => fileDetail(port, TEAM, fileKeyOf(file) ?? file),
    pictures: async (file: string, ids: string[]) => ({ pictures: await framePictures(port, TEAM, fileKeyOf(file) ?? file, ids) })
  } as unknown as FigmaApi;

  return designsHost({ api: () => api, post });
}
