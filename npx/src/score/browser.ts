import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launchChromium } from '../../../cli/lib/figma-sites/playwright-runtime';
import type { Grade } from '../../../packages/site-grade/src/types';
import type { OpenGrader } from './command';

const GRADE_SCRIPT = 'grade-page.js';
const PAGE_HEIGHT_PX = 900;
const NAVIGATION_TIMEOUT_MS = 45000;
const SCROLL_STEP_PX = 600;
const SCROLL_PAUSE_MS = 120;
const SETTLE_MS = 800;

type GradeWindow = { __feegaGrade: () => Promise<unknown> };

export async function openGrader(say: (line: string) => void, distDir: string): Promise<OpenGrader> {
  const browser = await launchChromium(say);
  const script = readFileSync(join(distDir, GRADE_SCRIPT), 'utf8');

  const grade: OpenGrader['grade'] = async (url, width) => {
    const context = await browser.newContext({ viewport: { width, height: PAGE_HEIGHT_PX }, acceptDownloads: false });
    const page = await context.newPage();

    try {
      await page.goto(url, { waitUntil: 'load', timeout: NAVIGATION_TIMEOUT_MS });
      await page.waitForLoadState('networkidle').catch(() => undefined);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += SCROLL_STEP_PX) {
        await page.evaluate((to) => window.scrollTo(0, to), y);
        await page.waitForTimeout(SCROLL_PAUSE_MS);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(SETTLE_MS);

      await page.addScriptTag({ content: script });
      const result = (await page.evaluate(() => (window as unknown as GradeWindow).__feegaGrade())) as Grade;
      const shot = await page.screenshot({ fullPage: false });

      return { grade: result, shot };
    } finally {
      await context.close();
    }
  };

  return { grade, close: () => browser.close() };
}
