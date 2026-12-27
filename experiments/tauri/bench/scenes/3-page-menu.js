const tab = q('[data-testid="tab"]');
const at = tab.getBoundingClientRect();
tab.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: at.x + 40, clientY: at.y + 12 }));
await wait(900);
await scene({ step: 'page-menu', items: [...document.querySelectorAll('[data-testid^="ctx-"]')].map((one) => one.dataset.testid).join() });
