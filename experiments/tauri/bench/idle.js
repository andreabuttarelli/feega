(() => {
  const counts = { raf: 0, rafMs: 0, timer: 0, timerMs: 0, messages: {}, timers: {}, rafs: {} };
  const bump = (table, key, ms = 0) => {
    const row = (table[key] ??= [0, 0]);
    row[0]++;
    row[1] += ms;
  };
  const named = (work) => `${work.name} ${String(work).replace(/\s+/g, ' ').slice(0, 90)}`;
  const raf = window.requestAnimationFrame.bind(window);
  const timeout = window.setTimeout.bind(window);
  const interval = window.setInterval.bind(window);
  const timed = (work, kind, table) =>
    typeof work !== 'function'
      ? work
      : function (...rest) {
          const start = performance.now();
          try {
            return work.apply(this, rest);
          } finally {
            const ms = performance.now() - start;
            counts[kind]++;
            counts[`${kind}Ms`] += ms;
            bump(table, named(work), ms);
          }
        };
  window.requestAnimationFrame = (work) => raf(timed(work, 'raf', counts.rafs));
  window.setTimeout = (work, ...rest) => timeout(timed(work, 'timer', counts.timers), ...rest);
  window.setInterval = (work, ...rest) => interval(timed(work, 'timer', counts.timers), ...rest);
  const top3 = (table) => Object.entries(table).sort((a, b) => b[1][1] - a[1][1] || b[1][0] - a[1][0]).slice(0, 4).map(([name, [times, ms]]) => [name, times, Math.round(ms)]);
  const snapshot = () => ({
    path: location.pathname, inner: innerWidth, raf: counts.raf, rafMs: Math.round(counts.rafMs), timer: counts.timer, timerMs: Math.round(counts.timerMs),
    messages: Object.entries(counts.messages).sort((a, b) => b[1][0] - a[1][0]).slice(0, 14).map(([name, [times]]) => [name, times]), timers: top3(counts.timers), rafs: top3(counts.rafs),
    animations: document.getAnimations?.().filter((one) => one.playState === 'running').length, canvases: document.querySelectorAll('canvas').length, videos: document.querySelectorAll('video').length
  });
  const clear = () => Object.assign(counts, { raf: 0, rafMs: 0, timer: 0, timerMs: 0, messages: {} }, (Object.keys(counts.timers).forEach((key) => delete counts.timers[key]), Object.keys(counts.rafs).forEach((key) => delete counts.rafs[key]), {}));
  for (const type of ['pointermove', 'pointerdown', 'pointerup', 'click', 'wheel', 'scroll', 'pointerover', 'pointerout', 'gotpointercapture', 'lostpointercapture']) {
    addEventListener(type, (event) => bump(counts.messages, `${event.isTrusted ? 'native' : 'made'} ${type}`), true);
  }
  const gaps = [];
  let beat = performance.now();
  interval(() => {
    const now = performance.now();
    now - beat > 700 && gaps.push([Math.round(beat), Math.round(now - beat)]);
    beat = now;
  }, 100);
  const answers = [];
  addEventListener('message', (event) => {
    const data = event.data;
    if (data?.idle === 'clear') { clear(); return; }
    if (data?.idle === 'ask') { top.postMessage({ idle: 'answer', row: snapshot() }, '*'); return; }
    if (data?.idle === 'answer') { answers.push(data.row); return; }
    bump(counts.messages, String([data?.type, data?.kind].filter(Boolean).join('/') || (data?.source ?? Object.keys(data ?? {}).slice(0, 3))));
  }, true);
  if (window !== top) { return; }
  const each = (frame, message) => { for (let i = 0; i < frame.length; i++) { frame[i].postMessage(message, '*'); each(frame[i], message); } };
  window.__idle = async (ms) => {
    clear();
    each(window, { idle: 'clear' });
    await new Promise((done) => timeout(done, ms));
    const mine = snapshot();
    answers.length = 0;
    each(window, { idle: 'ask' });
    await new Promise((done) => timeout(done, 2500));
    const boxes = [...document.querySelectorAll('iframe')].map((one) => ({ width: one.clientWidth, styled: one.style.width, shown: Math.round(one.getBoundingClientRect().width), id: one.dataset.testid ?? one.title }));
    return { mine, frames: answers.slice(), boxes, gaps: gaps.slice(-12), visible: document.visibilityState, focus: document.hasFocus() };
  };
})();
