import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Grade } from '../../../../packages/site-grade/src/types';
import { launchChrome, type Chrome } from '../agent-loop/chrome';
import { installedBrowser } from '../render-page';
import { Device } from '../agent-loop/frames';
import { NoBrowser, type Grader } from './score-audit';

export const GRADE_SCRIPT = 'grade-page.js';

const RUN_GRADE = 'window.__feegaGrade()';

const gradeAt = async (chrome: Chrome, device: Device, url: string, script: string): Promise<Grade> => {
  const page = await chrome.page(device);
  try {
    await page.open(url);
    await page.evaluate(script);

    return await page.evaluate<Grade>(RUN_GRADE);
  } finally {
    await page.close();
  }
};

export const pageGrader =
  (distDir: string): Grader =>
  async (url) => {
    const binary = await installedBrowser();
    if (!binary) {
      throw new NoBrowser();
    }

    const script = await readFile(join(distDir, GRADE_SCRIPT), 'utf8');
    const chrome = await launchChrome(binary);
    try {
      const desktop = await gradeAt(chrome, Device.Desktop, url, script);
      const mobile = await gradeAt(chrome, Device.Phone, url, script);

      return { desktop, mobile };
    } finally {
      await chrome.close();
    }
  };
