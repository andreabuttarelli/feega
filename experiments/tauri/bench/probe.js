(() => {
  if (window !== top || !location.href.startsWith('http://127.0.0.1')) {
    return;
  }

  const BLOCK_MS = 300;
  const BLOCKS = 6;
  const TICK_MS = 10;
  const PAN_MS = 3000;
  const PAN_STEP = 12;
  const SETTLE_MS = 8000;
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const tell = (event, data = {}) => {
    const kept = document.title;
    document.title = `probe:${JSON.stringify({ event, at: Date.now(), ...data })}`;
    setTimeout(() => (document.title = kept), 0);
  };
  const quantile = (values, share) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * share))];
  const appFrames = () => [...document.querySelectorAll('iframe[data-testid="app-frame"], iframe')];

  let ready = null;
  let answered = null;
  addEventListener('message', (event) => {
    if (event.data?.probe === 'ready' && ready === null) {
      ready = event.source;
      tell('site-ready');
    }
    if (event.data?.probe === 'blocked') {
      answered?.();
    }
  });

  addEventListener('error', (event) => tell('error', { message: String(event.message).slice(0, 200) }));

  const stall = async () => {
    const worst = [];
    for (let i = 0; i < BLOCKS; i++) {
      let lag = 0;
      let last = performance.now();
      const timer = setInterval(() => {
        const now = performance.now();
        lag = Math.max(lag, now - last - TICK_MS);
        last = now;
      }, TICK_MS);
      await sleep(200);
      const quiet = lag;
      lag = 0;
      const done = new Promise((resolve) => (answered = resolve));
      ready.postMessage({ probe: 'block', ms: BLOCK_MS }, '*');
      await Promise.race([done, sleep(3000)]);
      await sleep(100);
      clearInterval(timer);
      worst.push({ quiet: Math.round(quiet), blocked: Math.round(lag) });
    }
    tell('stall', { worst });
  };

  const pan = async () => {
    const canvas = document.elementFromPoint(innerWidth * 0.6, innerHeight * 0.5);
    const gaps = [];
    const start = performance.now();
    let last = start;
    while (last - start < PAN_MS) {
      const now = await new Promise(requestAnimationFrame);
      gaps.push(now - last);
      last = now;
      const forth = Math.floor((now - start) / 500) % 2 === 0;
      canvas.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: innerWidth * 0.6, clientY: innerHeight * 0.5, deltaX: forth ? PAN_STEP : -PAN_STEP, deltaY: 0 }));
    }
    gaps.shift();
    tell('pan', { target: canvas.dataset.testid ?? canvas.className, frames: gaps.length, p50: quantile(gaps, 0.5), p95: quantile(gaps, 0.95), max: Math.max(...gaps) });
  };

  const run = async () => {
    while (!document.body || document.body.getAttribute('data-host') !== 'open') {
      await sleep(20);
    }
    tell('editor-open');
    while (ready === null) {
      await sleep(20);
    }
    await sleep(SETTLE_MS);
    tell('frames', { count: appFrames().length, visible: document.visibilityState, hz: devicePixelRatio });
    await sleep(50);
    await stall();
    await sleep(500);
    await pan();
    await sleep(500);
    tell('done');
  };
  void run();
})();
