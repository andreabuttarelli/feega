import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { settingsStore } from '../../../desktop/src/main/store';
import type { CliEvents } from '../../../desktop/src/main/cli-process';
import type { CarriedDraft } from '../../../inspect/src/webview/carried-draft';
import { Order, deskService, type OrderOf, type Ports } from './desk';

type Host = { dir: string; port: number; events: CliEvents };

const DRAFT: CarriedDraft = {
  text: 'write this in the next place',
  pictures: [{ mimeType: 'image/png', data: 'cG5n' }],
  files: [{ name: 'notes.md', data: 'hello' }],
  pasted: [{ text: 'pasted text' }],
  stills: []
};

let data: string;
let shop: string;
let blog: string;
let hosts: Host[];
let orders: OrderOf[];

const settled = () => new Promise((done) => setTimeout(done, 5));
const last = (kind: Order) => orders.filter((order) => order.do === kind).at(-1);

const service = (ports: Partial<Ports> = {}) =>
  deskService({
    store: settingsStore(data),
    platform: 'darwin',
    send: (order) => void orders.push(order),
    start: async (dir, port, events) => {
      const host: Host = { dir: dir ?? '', port, events };
      hosts.push(host);

      return {
        pid: hosts.length,
        give: () => undefined,
        secret: `secret-${hosts.length}`,
        reached: () => undefined,
        stop: async () => {
          events.onExit('', { code: 0, signal: null });
        }
      };
    },
    ...ports
  });

const opened = async (desk: ReturnType<typeof service>, dir: string) => {
  desk.hear({ say: 'open', dir });
  await settled();
  hosts[hosts.length - 1].events.onUrl(`http://127.0.0.1:${4100 + hosts.length}/`);
  await settled();
  const { label } = last(Order.Navigate) as { label: string };
  desk.hear({ say: 'loaded', label });

  return label;
};

beforeEach(() => {
  data = mkdtempSync(join(tmpdir(), 'feega-place-'));
  shop = join(data, 'shop');
  blog = join(data, 'blog');
  mkdirSync(shop);
  mkdirSync(blog);
  hosts = [];
  orders = [];
});

afterEach(() => rmSync(data, { recursive: true, force: true }));

describe('carrying a draft to a place', () => {
  it('hands it straight to a project that is open', async () => {
    const desk = service();
    const label = await opened(desk, shop);
    orders = [];

    expect(await desk.placeProject(label, DRAFT)).toBe(true);
    expect(orders).toContainEqual({ do: Order.Place, label, draft: DRAFT });
    expect(desk.placeTake(label)).toBeNull();
  });

  it('holds it for an open project until its page asks', async () => {
    const desk = service();
    desk.hear({ say: 'open', dir: shop });
    await settled();
    const label = desk.projects().find((project) => project.dir === shop)!.label;

    expect(await desk.placeProject(label, DRAFT)).toBe(true);
    expect(orders.filter((order) => order.do === Order.Place)).toEqual([]);
    expect(desk.placeTake(label)).toEqual(DRAFT);
    expect(desk.placeTake(label)).toBeNull();
  });

  it('opens a closed project and keeps the draft until its page asks', async () => {
    const desk = service();
    await opened(desk, shop);
    orders = [];

    expect(await desk.placeProject(blog, DRAFT)).toBe(true);
    await settled();
    const target = desk.projects().find((project) => project.dir === blog)!;

    expect(target).toBeDefined();
    expect(orders.filter((order) => order.do === Order.Place)).toEqual([]);
    expect(desk.placeTake(target.label)).toEqual(DRAFT);
    expect(desk.placeTake(target.label)).toBeNull();
  });

  it('gives the draft back when the folder dialog is cancelled', async () => {
    const desk = service({ pick: async () => null });
    await opened(desk, shop);
    orders = [];

    expect(await desk.placeFolder(DRAFT)).toBe(false);
    expect(desk.projects().map((project) => project.dir)).toEqual([shop]);
    expect(desk.placeTake('project-1')).toBeNull();
    expect(orders.filter((order) => order.do === Order.Place)).toEqual([]);
  });

  it('opens the picked folder and holds the draft for its page', async () => {
    const desk = service({ pick: async () => blog });
    await opened(desk, shop);
    orders = [];

    expect(await desk.placeFolder(DRAFT)).toBe(true);
    await settled();
    const target = desk.projects().find((project) => project.dir === blog)!;

    expect(target).toBeDefined();
    expect(desk.placeTake(target.label)).toEqual(DRAFT);
  });

  it('holds it for the home until its page asks', async () => {
    const desk = service();
    await opened(desk, shop);
    orders = [];

    expect(await desk.placeHome(DRAFT)).toBe(true);
    await settled();
    const home = desk.spare();

    expect(home).not.toBeNull();
    expect(desk.placeTake(home!)).toEqual(DRAFT);
    expect(desk.placeTake(home!)).toBeNull();
  });
});
