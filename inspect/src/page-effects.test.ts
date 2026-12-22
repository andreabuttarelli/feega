import { describe, expect, it } from 'vitest';
import { CANVAS_ALLOW, CANVAS_SANDBOX, PLAY_FRAME_NAME, Verdict, effectRow, PageEffect, permissionVerdict, popupVerdict, schemeVerdict } from './page-effects';

const EDITOR = 'http://127.0.0.1:5000';
const PAGE = 'http://127.0.0.1:6000/download/thanks';

describe('a page Feega shows for editing', () => {
  it('cannot start a download, open a dialog or leave the frame on the canvas', () => {
    const tokens = CANVAS_SANDBOX.split(' ');

    expect(tokens).not.toContain('allow-downloads');
    expect(tokens).not.toContain('allow-modals');
    expect(tokens).not.toContain('allow-top-navigation');
    expect(tokens).not.toContain('allow-presentation');
  });

  it('keeps what an app needs to run in a frame', () => {
    expect(CANVAS_SANDBOX.split(' ')).toEqual(expect.arrayContaining(['allow-scripts', 'allow-same-origin', 'allow-forms']));
  });

  it('is denied camera, microphone, location, full screen and the clipboard in the frame policy', () => {
    for (const feature of ['camera', 'microphone', 'geolocation', 'fullscreen', 'clipboard-write']) {
      expect(CANVAS_ALLOW).toContain(`${feature} 'none'`);
    }
  });

  it('holds every effect on the canvas and runs every effect in Play', () => {
    for (const effect of Object.values(PageEffect)) {
      expect(effectRow(effect).canvas).toBe(Verdict.Hold);
      expect(effectRow(effect).play).toBe(Verdict.Run);
    }
  });
});

describe('a permission a page asks for', () => {
  it('is refused to a page on the canvas', () => {
    expect(permissionVerdict({ url: PAGE, editors: [EDITOR], playing: false })).toBe(Verdict.Hold);
  });

  it('is left alone in Play', () => {
    expect(permissionVerdict({ url: PAGE, editors: [EDITOR], playing: true })).toBe(Verdict.Run);
  });

  it('is left alone for the editor itself', () => {
    expect(permissionVerdict({ url: `${EDITOR}/`, editors: [EDITOR], playing: false })).toBe(Verdict.Run);
  });

  it('is refused when the asker is not known', () => {
    expect(permissionVerdict({ url: '', editors: [EDITOR], playing: false })).toBe(Verdict.Hold);
  });
});

describe('a window a page opens', () => {
  it('is held on the canvas', () => {
    expect(popupVerdict({ referrer: PAGE, frameName: '', editors: [EDITOR], playing: false })).toBe(Verdict.Hold);
  });

  it('runs in Play', () => {
    expect(popupVerdict({ referrer: PAGE, frameName: '', editors: [EDITOR], playing: true })).toBe(Verdict.Run);
  });

  it('runs for the sign-in popup of the app', () => {
    expect(popupVerdict({ referrer: PAGE, frameName: 'feega-sign-in', editors: [EDITOR], playing: false })).toBe(Verdict.Run);
  });

  it('runs when the editor opens it', () => {
    expect(popupVerdict({ referrer: `${EDITOR}/`, frameName: '', editors: [EDITOR], playing: false })).toBe(Verdict.Run);
  });
});

describe('a link scheme a page navigates to', () => {
  it('lets web addresses through', () => {
    expect(schemeVerdict('https://example.com/x', false)).toBe(Verdict.Run);
    expect(schemeVerdict('about:blank', false)).toBe(Verdict.Run);
  });

  it('holds mailto, tel and custom schemes on the canvas', () => {
    for (const url of ['mailto:a@b.c', 'tel:123', 'feega-effect-test://x', 'zoommtg://x']) {
      expect(schemeVerdict(url, false)).toBe(Verdict.Hold);
    }
  });

  it('lets them through in Play', () => {
    expect(schemeVerdict('mailto:a@b.c', true)).toBe(Verdict.Run);
  });
});

it('names the frame Play runs in', () => {
  expect(PLAY_FRAME_NAME).toBe('feega-play');
});
