import assert from 'node:assert/strict';
import type { Page } from '@playwright/test';

const SIZES_ON_CANVAS = 2;
const NOT_FOUND_TEXT = 'Not Found';

export type Look = { fontFamily?: string; color?: string };

export async function assertLiveHeading(page: Page, route: string, heading: string, look: Look): Promise<void> {
  const frames = page.frames().filter((frame) => URL.canParse(frame.url()) && new URL(frame.url()).pathname === route);
  assert.ok(frames.length >= SIZES_ON_CANVAS, `${route} is on the canvas in ${SIZES_ON_CANVAS} sizes, found ${frames.length}`);

  for (const frame of frames) {
    const text = await frame.locator('body').innerText();
    assert.ok(!text.includes(NOT_FOUND_TEXT), `${route} frame shows 404: ${text.slice(0, 40)}`);
    assert.ok(text.includes(heading), `${route} frame lacks "${heading}": ${text.slice(0, 60)}`);

    const seen = await frame.getByText(heading).first().evaluate((element) => {
      const style = getComputedStyle(element);

      return { fontFamily: style.fontFamily, color: style.color };
    });
    if (look.fontFamily) {
      assert.ok(seen.fontFamily.includes(look.fontFamily), `${route} frame heading font is ${seen.fontFamily}, wanted ${look.fontFamily}`);
    }

    if (look.color) {
      assert.equal(seen.color, look.color, `${route} frame heading colour`);
    }
  }
}
