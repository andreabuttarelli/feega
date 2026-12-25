(() => {
  if (window !== top || !location.href.startsWith('http://127.0.0.1')) {
    return;
  }

  const TITLE_MS = 150;
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  let telling = Promise.resolve();
  const tell = (event) => {
    const line = `probe:${JSON.stringify({ event, at: Date.now() })}`;
    telling = telling.then(async () => {
      const kept = document.title;
      document.title = line;
      await sleep(TITLE_MS);
      document.title = kept;
    });
  };

  let ready = false;
  addEventListener('message', (event) => {
    if (event.data?.probe === 'ready' && !ready) {
      ready = true;
      tell('site-ready');
    }
  });

  const run = async () => {
    while (!document.body || document.body.getAttribute('data-host') !== 'open') {
      await sleep(20);
    }
    tell('editor-open');
  };
  void run();
})();
