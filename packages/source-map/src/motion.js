import { SOURCE_ATTR } from './runtime.js';
import { nextFrame } from './rest.js';

export const MOTION_READ = 'feega:motion:read';
export const MOTION_STATE = 'feega:motion:state';
export const MOTION_SEEK = 'feega:motion:seek';
export const MOTION_PLAY = 'feega:motion:play';
export const MOTION_REPLAY = 'feega:motion:replay';
export const MOTION_CATCH = 'feega:motion:catch';
export const MOTION_EASE = 'feega:motion:ease';
export const MOTION_HOVER = 'feega:motion:hover';
const HOVER_HOLD_MS = 1200;
const OFFSET_EPSILON = 0.0001;

const HELD_KEY = 'feega:motion:held';
const HOLD_MS = 1500;
const RESERVED_KEYFRAME_KEYS = new Set(['offset', 'easing', 'composite', 'computedOffset']);
const FINITE_ONLY = Number.isFinite;

const kindOf = (animation) => (animation.transitionProperty !== undefined ? 'transition' : animation.animationName !== undefined ? 'animation' : null);

function describe(animation, index) {
  const kind = kindOf(animation);
  const effect = animation.effect;
  const target = effect?.target;
  if (!kind || !target) {
    return null;
  }
  const timing = effect.getComputedTiming();
  const declared = effect.getTiming();
  const tagged = target.closest?.(`[${SOURCE_ATTR}]`);
  const source = tagged?.getAttribute(SOURCE_ATTR) ?? null;
  const name = kind === 'animation' ? animation.animationName : animation.transitionProperty;
  const stops = effect.getKeyframes().map((frame) => ({
    offset: frame.computedOffset ?? frame.offset ?? 0,
    props: Object.fromEntries(Object.entries(frame).filter(([key]) => !RESERVED_KEYFRAME_KEYS.has(key)).map(([key, value]) => [key, String(value)]))
  }));

  return {
    id: `${source}|${kind}|${name}|${index}`,
    source,
    classes: typeof target.className === 'string' ? target.className : '',
    kind,
    name,
    duration: FINITE_ONLY(timing.duration) ? timing.duration : 0,
    delay: timing.delay,
    iterations: FINITE_ONLY(timing.iterations) ? timing.iterations : 0,
    easing: declared.easing,
    stops
  };
}

const splitTop = (text) => {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const ch of text) {
    depth += ch === '(' ? 1 : ch === ')' ? -1 : 0;
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current.trim());
  return parts;
};

const toMs = (token) => (token.endsWith('ms') ? parseFloat(token) : parseFloat(token) * 1000);

function idleTransitions(doc, source) {
  const element = doc.querySelector(`[${SOURCE_ATTR}=${JSON.stringify(source)}]`);
  if (!element) {
    return [];
  }
  const style = doc.defaultView.getComputedStyle(element);
  const properties = splitTop(style.transitionProperty);
  const durations = splitTop(style.transitionDuration);
  const delays = splitTop(style.transitionDelay);
  const easings = splitTop(style.transitionTimingFunction);

  return properties.flatMap((name, index) => {
    const duration = toMs(durations[index % durations.length]);
    if (!duration) {
      return [];
    }

    return [{ id: `${source}|transition|${name}|idle`, source, classes: typeof element.className === 'string' ? element.className : '', kind: 'transition', name, duration, delay: toMs(delays[index % delays.length]), iterations: 1, easing: easings[index % easings.length], stops: [] }];
  });
}

export function motionBridge(win, send) {
  const doc = win.document;
  let watched = null;
  const own = () => doc.getAnimations().filter((a) => kindOf(a) && a.effect?.target);

  function state() {
    const live = own().map(describe).filter(Boolean);
    const idle = watched ? idleTransitions(doc, watched).filter((t) => !live.some((l) => l.kind === 'transition' && l.name === t.name && l.source === watched)) : [];

    return { type: MOTION_STATE, animations: [...live, ...idle], time: own()[0]?.currentTime ?? 0, playing: own().some((a) => a.playState === 'running') };
  }

  function seek(time) {
    for (const animation of own()) {
      animation.pause();
      animation.currentTime = time;
    }
    send(state());
  }

  function play(playing) {
    for (const animation of own()) {
      playing ? animation.play() : animation.pause();
    }
    send(state());
  }

  function ease(request) {
    const animation = own().find((a, index) => describe(a, index)?.id === request.id);
    if (!animation) {
      return;
    }
    if (request.offset === null) {
      animation.effect.updateTiming({ easing: request.easing });
    } else {
      const frames = animation.effect.getKeyframes();
      const frame = frames.find((f) => Math.abs((f.computedOffset ?? f.offset) - request.offset) < OFFSET_EPSILON);
      if (frame) {
        frame.easing = request.easing;
        animation.effect.setKeyframes(frames);
      }
    }
    send(state());
  }

  function hover(source) {
    const element = doc.querySelector(`[${SOURCE_ATTR}=${JSON.stringify(source)}]`);
    if (!element) {
      return;
    }
    const init = { pointerType: 'mouse', isPrimary: true, bubbles: false };
    element.dispatchEvent(new win.PointerEvent('pointerenter', init));
    win.setTimeout(() => element.dispatchEvent(new win.PointerEvent('pointerleave', init)), HOVER_HOLD_MS);
  }

  function replay() {
    try {
      win.sessionStorage.setItem(HELD_KEY, '1');
    } catch {
      return;
    }
    win.location.reload();
  }

  function catchNew() {
    const seen = new WeakSet();
    const until = win.performance.now() + HOLD_MS;
    const frame = () => {
      for (const animation of own()) {
        if (!seen.has(animation)) {
          seen.add(animation);
          animation.pause();
          animation.currentTime = 0;
        }
      }
      if (win.performance.now() < until) {
        nextFrame(win)(frame);
        return;
      }
      send(state());
    };
    frame();
  }

  function hold() {
    let held = false;
    try {
      held = win.sessionStorage.getItem(HELD_KEY) === '1';
      win.sessionStorage.removeItem(HELD_KEY);
    } catch {
      return;
    }
    if (held) {
      catchNew();
    }
  }

  hold();

  return {
    [MOTION_READ]: (request) => {
      watched = request.source === undefined ? watched : request.source;
      send(state());
    },
    [MOTION_SEEK]: (request) => seek(request.time),
    [MOTION_PLAY]: (request) => play(request.playing),
    [MOTION_REPLAY]: replay,
    [MOTION_EASE]: ease,
    [MOTION_HOVER]: (request) => hover(request.source),
    [MOTION_CATCH]: (request) => ((watched = request.source ?? null), catchNew())
  };
}
