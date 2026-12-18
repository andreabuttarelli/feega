import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { FREEZE_ATTR, freezePage, thawPage } from './freeze.js';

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

  it('thaws a frozen page so an edited element shows its end state', () => {
    const doc = docOf('<h1>Title</h1>');
    freezePage(doc);
    thawPage(doc);

    expect(doc.querySelectorAll(`style[${FREEZE_ATTR}]`)).toHaveLength(0);
  });

  it('plays again only the videos that autoplay', () => {
    const doc = docOf('<video autoplay></video><video></video>');
    const play = vi.fn(() => Promise.resolve());
    doc.querySelectorAll('video').forEach((video) => ((video as HTMLVideoElement).play = play));
    thawPage(doc);

    expect(play).toHaveBeenCalledTimes(1);
  });
});
