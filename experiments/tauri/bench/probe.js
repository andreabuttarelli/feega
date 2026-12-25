(() => {
  if (window !== top || !location.href.startsWith('http://127.0.0.1')) {
    return;
  }

  const BLOCK_MS = 300;
  const BLOCKS = 6;
  const TITLE_MS = 150;
  const TICK_MS = 10;
  const PAN_MS = 3000;
  const PAN_STEP = 12;
  const ZOOM_STEP = 6;
  const KEYS = 30;
  const SETTLE_MS = 5000;
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  let telling = Promise.resolve();
  const tell = (event, data = {}) => {
    const line = `probe:${JSON.stringify({ event, at: Date.now(), ...data })}`;
    telling = telling.then(async () => {
      const kept = document.title;
      document.title = line;
      await sleep(TITLE_MS);
      document.title = kept;
    });
    return telling;
  };
  const quantile = (values, share) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * share))];
  const appFrames = () => [...document.querySelectorAll('iframe[data-testid="app-frame"], iframe')];

  let ready = null;
  let answered = null;
  addEventListener('message', (event) => {
    if (event.data?.probe === 'ready') {
      ready === null && tell('site-ready');
      ready = event.source;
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
      const done = new Promise((resolve) => (answered = () => resolve(true)));
      ready.postMessage({ probe: 'block', ms: BLOCK_MS }, '*');
      const ran = await Promise.race([done, sleep(3000)]);
      await sleep(100);
      clearInterval(timer);
      worst.push({ quiet: Math.round(quiet), blocked: Math.round(lag), ran: ran === true });
    }
    tell('stall', { worst });
  };

  const frame = () => new Promise(requestAnimationFrame);
  const report = (event, gaps, more = {}) => tell(event, { frames: gaps.length, p50: quantile(gaps, 0.5), p95: quantile(gaps, 0.95), max: Math.max(...gaps), ...more });

  const paced = async (ms, act) => {
    const gaps = [];
    let last = await frame();
    const start = last;
    while (last - start < ms) {
      act(last - start);
      const now = await frame();
      gaps.push(now - last);
      last = now;
    }
    return gaps;
  };

  const camera = (zooming) => {
    const at = { clientX: innerWidth * 0.7, clientY: innerHeight * 0.5 };
    const canvas = document.elementFromPoint(at.clientX, at.clientY);
    return (spent) => {
      const forth = Math.floor(spent / 500) % 2 === 0 ? 1 : -1;
      const move = zooming ? { deltaY: forth * ZOOM_STEP, ctrlKey: true } : { deltaX: forth * PAN_STEP };
      canvas.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, ...at, ...move }));
    };
  };

  const type = async () => {
    const box = document.querySelector('.chat-shell textarea');
    box.focus();
    const waits = [];
    for (let i = 0; i < KEYS; i++) {
      const start = performance.now();
      document.execCommand('insertText', false, 'a');
      await frame();
      await new Promise((done) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = done;
        channel.port2.postMessage(0);
      });
      waits.push(performance.now() - start);
      await sleep(30);
    }
    await report('type', waits, { typed: box.value.length });
  };

  const edge = async () => {
    const divider = document.querySelector('[data-testid="chat-divider"]');
    const from = divider.getBoundingClientRect().x;
    divider.setPointerCapture = () => undefined;
    const fire = (type, x) => divider.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, isPrimary: true, clientX: x, clientY: 400 }));
    fire('pointerdown', from);
    const gaps = await paced(2000, (spent) => fire('pointermove', from - 90 + 90 * Math.cos(spent / 250)));
    fire('pointerup', from);
    await report('edge', gaps);
  };

  const styled = async (css, name) => {
    const sheet = document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
    await sleep(700);
    await report(`rest-${name}`, await paced(1500, () => undefined));
    await report(`pan-${name}`, await paced(PAN_MS, camera(false)));
    sheet.remove();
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
    await tell('frames', { count: appFrames().length, visible: document.visibilityState, hz: devicePixelRatio });
    await stall();
    await sleep(500);
    await report('rest', await paced(1500, () => undefined));
    await report('pan', await paced(PAN_MS, camera(false)));
    await report('zoom', await paced(PAN_MS, camera(true)));
    await type();
    await edge();
    await styled('iframe { visibility: hidden !important }', 'no-frames');
    await styled('iframe { display: none !important }', 'frames-gone');
    await styled('* { backdrop-filter: none !important; -webkit-backdrop-filter: none !important }', 'no-blur');
    await sleep(500);
    tell('done');
  };
  void run();
})();
