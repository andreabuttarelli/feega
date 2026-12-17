import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Grade } from '../../../../packages/site-grade/src/types';
import { chromeBinary, launchChrome } from '../agent-loop/chrome';
import { Device } from '../agent-loop/frames';
import type { Grader } from './score-audit';

export const GRADE_SCRIPT = 'grade-page.js';

const NO_BROWSER = 'No headless browser is installed here.';
const RUN_GRADE = 'window.__feegaGrade()';

export const pageGrader =
  (distDir: string): Grader =>
  async (url) => {
    const binary = await chromeBinary();
    if (!binary) {
      throw new Error(NO_BROWSER);
    }

    const script = await readFile(join(distDir, GRADE_SCRIPT), 'utf8');
    const chrome = await launchChrome(binary);
    try {
      const page = await chrome.page(Device.Desktop);
      await page.open(url);
      await page.evaluate(script);

      return await page.evaluate<Grade>(RUN_GRADE);
    } finally {
      await chrome.close();
    }
  };
