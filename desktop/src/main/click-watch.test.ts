import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { clickWatch } from './click-watch';
import { Answer, hearClicks, type HeardClick } from './clicks-heard';
import { faultOf, logFaults } from './editor-faults';

const nothing: HeardClick = { on: 'button', x: 10, y: 5, answer: Answer.Nothing, drew: true };
const changed: HeardClick = { ...nothing, answer: Answer.Changed };

function watch() {
  const log = vi.fn();
  const stuck = vi.fn();
  let time = 0;
  const heard = clickWatch({ log, stuck, now: () => time });

  return { log, stuck, heard, wait: (ms: number) => (time += ms) };
}

describe('clicks that get no answer', () => {
  it('says so when three of the last five did nothing, and writes where they were', () => {
    const { log, stuck, heard } = watch();

    [nothing, changed, nothing, changed].forEach(heard);
    expect(stuck).not.toHaveBeenCalled();
    heard(nothing);

    expect(stuck).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('clicks-unanswered', { clicks: Array.from({ length: 3 }, () => ({ on: 'button', x: 10, y: 5, drew: true })) });
  });

  it('says nothing for one here and there', () => {
    const { stuck, heard, wait } = watch();

    [nothing, changed, changed, nothing, changed, changed, nothing].forEach(heard);
    wait(31_000);
    [nothing, nothing].forEach(heard);

    expect(stuck).not.toHaveBeenCalled();
  });
});

describe('what the editor window tells', () => {
  function page(html: string) {
    vi.useFakeTimers();
    const win = new JSDOM(html, { pretendToBeVisual: true }).window as unknown as Window & typeof globalThis;
    const clicks: HeardClick[] = [];
    vi.spyOn(win, 'setTimeout').mockImplementation(((run: () => void, ms: number) => setTimeout(run, ms)) as never);
    hearClicks(win, { clicked: (click) => void clicks.push(click), accept: () => true });

    const press = async (selector: string) => {
      win.document.querySelector(selector)!.dispatchEvent(new win.MouseEvent('pointerdown', { bubbles: true, clientX: 512, clientY: 384 }));
      await vi.advanceTimersByTimeAsync(1500);
    };

    return { win, clicks, press };
  }

  it('tells a dead button from one that answers', async () => {
    const { win, clicks, press } = page('<button id="dead">Pages</button><button id="live">Menu</button>');
    win.document.querySelector('#live')!.addEventListener('pointerdown', () => win.document.body.setAttribute('data-open', ''));

    await press('#dead');
    await press('#live');

    expect(clicks.map(({ answer }) => answer)).toEqual([Answer.Nothing, Answer.Changed]);
    expect(clicks[0]).toMatchObject({ on: 'button', x: 50, y: 50 });
  });

  it('does not take a clock that ticks by itself for an answer', async () => {
    const { win, clicks, press } = page('<button id="dead">Pages</button><time>0</time>');
    const clock = win.document.querySelector('time')!;
    const ticking = setInterval(() => (clock.textContent = String(Date.now())), 100);

    await press('#dead');
    clearInterval(ticking);

    expect(clicks.map(({ answer }) => answer)).toEqual([Answer.Nothing]);
  });

  it('leaves out what has nothing to do: text, a disabled button, the tab already open', async () => {
    const { clicks, press } = page('<p>Hi</p><button disabled>No</button><button role="tab" aria-selected="true">Style</button>');

    await press('p');
    await press('button:disabled');
    await press('[role=tab]');

    expect(clicks).toEqual([]);
  });
});

it('names an error of the editor once, by its code and place, without its words', () => {
  let said: (...args: unknown[]) => void = () => undefined;
  const log = vi.fn();
  logFaults({ on: (_name: string, heard: typeof said) => (said = heard) } as never, () => 'http://127.0.0.1:4100/', log);
  const message = 'Uncaught Error: https://svelte.dev/e/effect_update_depth_exceeded';

  said({}, 3, message, 7, 'http://127.0.0.1:4100/panel.js?v=2');
  said({}, 3, message, 7, 'http://127.0.0.1:4100/panel.js?v=2');
  said({}, 3, message, 7, 'http://127.0.0.1:5173/the-persons-app.js');
  said({}, 3, 'a line the editor printed', 7, 'http://127.0.0.1:4100/panel.js');

  expect(log.mock.calls).toEqual([['editor-error', { what: 'effect_update_depth_exceeded', at: 'panel.js:7' }]]);
  expect(faultOf('Uncaught TypeError: cannot read /Users/ana/site.ts', 'http://127.0.0.1:4100/panel.js', 7)).toEqual({ what: 'TypeError', at: 'panel.js:7' });
  expect(faultOf('Uncaught TypeError: x', 'http://127.0.0.1:4100/panel-chunks/panel-c3c9a971.js', 7)).toEqual({ what: 'TypeError', at: 'panel.js:7' });
});
