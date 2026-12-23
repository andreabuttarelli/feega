import type { Page } from '@playwright/test';

type Kit = {
  open: (flagOn: boolean, agents: string[]) => Promise<Page>;
  shot: (page: Page, name: string) => Promise<void>;
  wanted: (name: string) => boolean;
  agents: string[];
};

const NOCTURNE = 'a site for my night train company, Nocturne';
const DASHBOARD = 'a dashboard to follow the orders of my bakery';
const WORKING_MS = 1700;
const DONE_MS = 7200;
const IMPORT_MS = 2600;
const BUILD_MS = 2000;

const toForm = async (page: Page) => {
  await page.getByText('new project', { exact: true }).first().click();
  await page.locator('.np-area, .np-connect').first().waitFor();
};

const typeRequest = async (page: Page, request = NOCTURNE) => {
  await page.locator('.np-area').fill(request);
  await page.locator('.np-area').dispatchEvent('input');
};

const toLooks = async (page: Page) => {
  await typeRequest(page);
  await page.locator('.np-area').press('Enter');
};

export async function runScenes({ open, shot, wanted, agents }: Kit) {
  if (wanted('01-ask') || wanted('02-options') || wanted('03-working') || wanted('04-done') || wanted('04b-open') || wanted('06-building')) {
    const page = await open(true, agents);
    await toForm(page);
    if (wanted('01-ask')) {
      await page.waitForTimeout(500);
      await shot(page, '01-ask');
    }
    if (wanted('02-options')) {
      await typeRequest(page);
      await page.locator('.np-options').click();
      await shot(page, '02-options');
      await page.locator('.np-options').click();
    }
    if (wanted('03-working') || wanted('04-done') || wanted('04b-open') || wanted('06-building')) {
      await toLooks(page);
      await page.waitForTimeout(WORKING_MS);
      if (wanted('03-working')) {
        await shot(page, '03-working');
      }
      await page.waitForTimeout(DONE_MS - WORKING_MS);
      if (wanted('04-done')) {
        await shot(page, '04-done');
      }
      if (wanted('04b-open')) {
        await page.locator('.np-col').nth(0).click();
        await page.locator('.np-desktop').waitFor();
        await page.waitForTimeout(300);
        await shot(page, '04b-open');
        await page.getByText('Back', { exact: true }).click();
      }
      if (wanted('06-building')) {
        await page.locator('.np-col').nth(1).click();
        await page.getByText('Use this look').click();
        await page.waitForTimeout(BUILD_MS);
        await shot(page, '06-building');
      }
    }
    await page.close();
  }

  if (wanted('05-figma')) {
    const page = await open(true, agents);
    await toForm(page);
    await page.getByRole('button', { name: 'Figma' }).click();
    await page.locator('.np-link').fill('https://www.figma.com/design/AbC123/Nocturne-brand-kit');
    await typeRequest(page);
    await page.locator('.np-area').press('Enter');
    await page.waitForTimeout(IMPORT_MS);
    await shot(page, '05-figma');
    await page.close();
  }

  if (wanted('08-dashboard')) {
    const page = await open(true, agents);
    await toForm(page);
    await typeRequest(page, DASHBOARD);
    await page.locator('.np-area').press('Enter');
    await page.waitForTimeout(DONE_MS);
    await shot(page, '08-dashboard');
    await page.locator('.np-col').nth(0).click();
    await page.locator('.np-desktop').waitFor();
    await page.waitForTimeout(300);
    await shot(page, '08b-dashboard-open');
    await page.close();
  }

  for (const [name, request] of [['09-app', 'a planner app for my week'], ['10-shop', 'a shop for my ceramics studio']]) {
    if (wanted(name)) {
      const page = await open(true, agents);
      await toForm(page);
      await typeRequest(page, request);
      await page.locator('.np-area').press('Enter');
      await page.waitForTimeout(DONE_MS);
      await shot(page, name);
      await page.close();
    }
  }

  for (const [name, faults, waitMs] of [['11-failed', '2:timeout', DONE_MS], ['12-slow', '', 2400]] as const) {
    if (wanted(name)) {
      const page = await open(true, agents);
      await page.evaluate(([faultList]) => {
        localStorage.setItem('feega.newProjectFaults', faultList);
        localStorage.setItem('feega.newProjectSlowMs', '900');
      }, [faults]);
      await toForm(page);
      await toLooks(page);
      await page.waitForTimeout(waitMs);
      await shot(page, name);
      await page.close();
    }
  }

  if (wanted('07-no-agent')) {
    const page = await open(true, []);
    await toForm(page);
    await page.waitForSelector('.np-connect');
    await shot(page, '07-no-agent');
    await page.close();
  }
}
