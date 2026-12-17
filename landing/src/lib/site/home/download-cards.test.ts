import { describe, expect, it } from 'vitest';
import { DESKTOP_FILES } from '../download/thanks';
import { DOCS_URL, EDITORS, MARKETPLACE_URL, OPEN_VSX_URL } from '../links';
import { SITE_PATHS } from '../paths';
import { THANKS_PATH } from '../download/path';
import { COMPARE_CARDS } from './compare-cards';
import { DOWNLOAD_CARDS, REQUIREMENT_LINKS } from './download-cards';

const KNOWN_EXTERNAL = [MARKETPLACE_URL, OPEN_VSX_URL, ...EDITORS.map((editor) => editor.installUrl)];
const KNOWN_TARGETS = DESKTOP_FILES.map((file) => file.target);

const resolves = (href: string): boolean => {
  if (KNOWN_EXTERNAL.includes(href) || href.startsWith(`${DOCS_URL}/`)) {
    return true;
  }
  if (href.startsWith(`${THANKS_PATH}?`)) {
    return KNOWN_TARGETS.includes(new URLSearchParams(href.split('?')[1]).get('target') ?? '');
  }
  return SITE_PATHS.includes(href);
};

describe('download cards', () => {
  it('ogni link porta a un target o a una pagina che esiste', () => {
    const hrefs = [...DOWNLOAD_CARDS.flatMap((card) => card.links.map((link) => link.href)), ...REQUIREMENT_LINKS.map((link) => link.href)];

    expect(hrefs.filter((href) => !resolves(href))).toEqual([]);
  });

  it('le piattaforme sono quelle supportate', () => {
    expect(DOWNLOAD_CARDS.map((card) => card.name)).toEqual(['macOS', 'Windows', 'Linux', 'VS Code', 'npx feega']);
  });

  it('nessuna scena è usata due volte nella home', () => {
    const scenes = [...DOWNLOAD_CARDS.map((card) => card.scene), ...COMPARE_CARDS.map((card) => card.backdrop)];

    expect(new Set(scenes).size).toBe(scenes.length);
  });

  it('solo Windows è beta', () => {
    expect(DOWNLOAD_CARDS.filter((card) => card.badge === 'beta').map((card) => card.name)).toEqual(['Windows']);
  });

  it('npx feega porta il comando da copiare', () => {
    expect(DOWNLOAD_CARDS.find((card) => card.name === 'npx feega')?.command).toBe('npx feega');
  });
});
