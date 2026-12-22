const PIECE_MS = 3;

export function whole(steps) {
  let step = steps.next();
  while (!step.done) {
    step = steps.next();
  }

  return step.value;
}

export function inPieces(win, start, done) {
  let running = false;
  let again = false;

  function piece(steps) {
    const until = win.performance.now() + PIECE_MS;
    let step = steps.next();
    while (!step.done && win.performance.now() < until) {
      step = steps.next();
    }
    if (!step.done) {
      win.setTimeout(() => piece(steps), 0);
      return;
    }
    done(step.value);
    running = again;
    again = false;
    running && piece(start());
  }

  return () => {
    if (running) {
      again = true;
      return;
    }
    running = true;
    piece(start());
  };
}
