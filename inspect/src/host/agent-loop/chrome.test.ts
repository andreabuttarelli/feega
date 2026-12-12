import { createServer, type Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Device } from '@feega/properties-panel/devices';
import { chromeBinary, launchChrome, type Chrome } from './chrome';

const PAGE = '<!doctype html><title>Probe</title><body style="margin:0"><h1 id="t" style="margin:0;height:3000px">Tall</h1><script>window.ready = 1</script>';

const binary = await chromeBinary();

describe.skipIf(!binary)('headless Chrome driver', () => {
  let server: Server;
  let url: string;
  let chrome: Chrome;

  beforeAll(async () => {
    server = createServer((_, res) => res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
    chrome = await launchChrome(binary!);
  });

  afterAll(async () => {
    await chrome.close();
    server.close();
  });

  it('opens a page at the width of a device and evaluates in it', async () => {
    const page = await chrome.page(Device.Phone);
    await page.open(url);

    expect(await page.evaluate('[innerWidth, document.title, window.ready]')).toEqual([390, 'Probe', 1]);
    await page.close();
  });

  it('shoots a png of the page, capped in height', async () => {
    const page = await chrome.page(Device.Desktop);
    await page.open(url);

    const png = Buffer.from(await page.screenshot(), 'base64');

    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(1440);
    expect(png.readUInt32BE(20)).toBeLessThanOrEqual(3000);
    await page.close();
  });

  it('says what a failing script threw', async () => {
    const page = await chrome.page(Device.Desktop);
    await page.open(url);

    await expect(page.evaluate('(() => { throw new Error("boom") })()')).rejects.toThrow('boom');
    await page.close();
  });
});
