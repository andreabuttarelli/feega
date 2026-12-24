const NOT_FOUND = 404;
const OK = 200;
const POLL_MS = 500;
const CALM_MS = 1000;
const MAX_TRIES = 20;
const STYLESHEET_LINK = /<link\b[^>]*>/gi;
const HREF = /\bhref="([^"]+)"/i;
const IS_STYLESHEET = /\brel="stylesheet"/i;

export type Sheet = { status: number; size: number };

export type PagePorts = {
  page: (route: string) => Promise<{ status: number; html: string }>;
  sheet: (href: string) => Promise<Sheet>;
  pause: (ms: number) => Promise<void>;
};

const sheetsOf = (html: string): string[] => (html.match(STYLESHEET_LINK) ?? []).filter((tag) => IS_STYLESHEET.test(tag)).flatMap((tag) => HREF.exec(tag)?.[1] ?? []);

async function looksReady(route: string, { page, sheet }: PagePorts): Promise<boolean> {
  const answer = await page(route).catch(() => null);
  if (!answer || answer.status === NOT_FOUND) {
    return false;
  }

  const sheets = await Promise.all(sheetsOf(answer.html).map((href) => sheet(href).catch(() => null)));

  return sheets.every((found) => found !== null && found.status === OK && found.size > 0);
}

export async function waitForPage(route: string, ports: PagePorts): Promise<boolean> {
  for (let tried = 0; tried < MAX_TRIES; tried++) {
    if (await looksReady(route, ports)) {
      await ports.pause(CALM_MS);
      if (await looksReady(route, ports)) {
        return true;
      }
    }

    await ports.pause(POLL_MS);
  }

  return false;
}
