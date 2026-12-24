// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { LEAVE_PATH, leaveOnPageHide, sendLeave } from './leave-beacon';

const textOf = (blob: Blob): Promise<string> =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });

describe('saving when the page closes', () => {
  it('sends the project as JSON, which a form check does not refuse', async () => {
    const sent: { url: string; data: Blob }[] = [];

    sendLeave('p1', (url, data) => (sent.push({ url, data }), true));

    expect(sent[0].url).toBe(LEAVE_PATH);
    expect(sent[0].data.type).toBe('application/json');
    expect(JSON.parse(await textOf(sent[0].data))).toEqual({ project: 'p1' });
  });

  it('sends once when the page is hidden, and not after it is released', () => {
    const urls: string[] = [];
    const release = leaveOnPageHide(() => 'p1', (url) => (urls.push(url), true));

    window.dispatchEvent(new Event('pagehide'));
    release();
    window.dispatchEvent(new Event('pagehide'));

    expect(urls).toEqual([LEAVE_PATH]);
  });
});
