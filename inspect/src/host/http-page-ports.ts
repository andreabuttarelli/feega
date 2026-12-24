import { setTimeout as pause } from 'node:timers/promises';
import type { PagePorts } from './route-answers';

export function httpPagePorts(origin: string): PagePorts {
  return {
    page: async (route) => {
      const reply = await fetch(new URL(route, origin));

      return { status: reply.status, html: await reply.text() };
    },
    sheet: async (href) => {
      const reply = await fetch(new URL(href, origin));

      return { status: reply.status, size: (await reply.text()).length };
    },
    pause: (ms) => pause(ms)
  };
}
