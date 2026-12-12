import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { FREEZE_ATTR, freezePage } from './freeze.js';

const docOf = (html: string) => new JSDOM(`<body>${html}</body>`).window.document;

describe('freezePage', () => {
  it('adds one style that stops animations and transitions', () => {
    const doc = docOf('<div></div>');
    freezePage(doc);
    freezePage(doc);

    const styles = doc.querySelectorAll(`style[${FREEZE_ATTR}]`);
    expect(styles).toHaveLength(1);
    expect(styles[0].textContent).toContain('animation-play-state:paused');
  });

  it('pauses every video', () => {
    const doc = docOf('<video></video><video></video>');
    const pause = vi.fn();
    doc.querySelectorAll('video').forEach((video) => ((video as HTMLVideoElement).pause = pause));
    freezePage(doc);

    expect(pause).toHaveBeenCalledTimes(2);
  });
});
