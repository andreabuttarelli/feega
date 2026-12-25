dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
press(q('.chat-shell'));
const tools = [...q('[data-testid="action-pill"]').querySelectorAll('button')];
tools[1].click();
await wait(1200);
const frame = q('[data-testid="canvas-open"]');
const at = frame.getBoundingClientRect();
const [x, y] = [at.x + at.width * 0.25, at.y + at.height * 0.27];
for (const type of ['pointermove', 'pointerdown', 'pointerup']) { fire(frame, type, x, y); }
frame.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y, detail: 1 }));
await wait(2500);
await scene({ step: 'selected', tools: tools.map((one) => one.ariaLabel).join(), panel: Boolean(q('[data-testid="controls-panel"]')) });
