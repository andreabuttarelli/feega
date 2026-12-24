import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locator } from '@playwright/test';
import { DARK, openPanel, type AiOverride } from './harness.mts';

const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = process.env.FIXTURE_MODULES ?? fileURLToPath(new URL('../../node_modules', import.meta.url));
const READY_MS = 90_000;
const SETTLE_MS = 1500;
const ANIMATION_MS = 500;

export type Screen = { width: number; height: number };

export const SCREENS: Record<string, Screen> = { '390x844': { width: 390, height: 844 }, '360x740': { width: 360, height: 740 }, '440x956': { width: 440, height: 956 } };

export async function openPhone(ai?: AiOverride, prepare?: (root: string) => void) {
  const key = process.env.SCREEN ?? '390x844';
  const screen = SCREENS[key];
  const out = process.env.SHOTS_DIR!;
  const engine = process.env.ENGINE === 'webkit' ? 'webkit' : 'chromium';
  mkdirSync(out, { recursive: true });

  const root = mkdtempSync(join(tmpdir(), 'phone-e2e-'));
  cpSync(SITE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  prepare?.(root);

  const panel = await openPanel(root, DARK, undefined, ai, { phone: { ...screen, engine } });
  const { page } = panel;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.waitForFunction(() => document.querySelector('[data-testid="app-frame"][src]'), undefined, { timeout: READY_MS }).catch(async (error) => {
    await page.screenshot({ path: join(out, 'not-ready.png') });
    throw error;
  });
  await page.frameLocator('[data-testid="app-frame"]').locator('#title').waitFor({ timeout: READY_MS });
  await page.waitForTimeout(SETTLE_MS);

  const shot = async (name: string) => {
    await page.waitForTimeout(ANIMATION_MS);
    await page.screenshot({ path: join(out, `${engine}-${key}-${name}.png`) });
  };
  const inPage = () => page.frameLocator('[data-testid="app-frame"]');

  const touch = engine === 'webkit';
  const tap = (target: Locator, position?: { x: number; y: number }) => (touch ? target.tap({ position }) : target.click({ position }));
  const tapAt = (x: number, y: number) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));

  return { panel, page, shot, inPage, errors, screen, engine, key, tap, tapAt, root };
}
