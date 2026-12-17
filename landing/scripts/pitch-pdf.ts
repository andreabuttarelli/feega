import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { PITCH_PDF_STATIC, PITCH_PRINT_PATH, SLIDE_HEIGHT, SLIDE_WIDTH } from '../src/lib/pitch/pitch.ts';

const BASE_URL = process.argv[2] ?? 'http://localhost:5173';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: SLIDE_WIDTH, height: SLIDE_HEIGHT } });

await page.goto(`${BASE_URL}${PITCH_PRINT_PATH}`, { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);

const pdf = await page.pdf({ width: `${SLIDE_WIDTH}px`, height: `${SLIDE_HEIGHT}px`, printBackground: true, preferCSSPageSize: true });
writeFileSync(resolve(PITCH_PDF_STATIC), pdf);

await browser.close();
