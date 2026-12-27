const wide = [...document.querySelectorAll('button')].filter((one) => /full|expand|float|wide|focus/i.test(`${one.ariaLabel} ${one.title} ${one.dataset.testid}`));
wide[0]?.click();
await wait(1200);
await scene({ step: 'floating', buttons: wide.map((one) => one.ariaLabel ?? one.title).join(), floating: Boolean(q('[data-testid="chat-float"]')) });
