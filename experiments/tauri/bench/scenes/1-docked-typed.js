const box = q('.chat-shell textarea, textarea');
box.focus();
document.execCommand('insertText', false, 'make the title\nshorter and warmer, please');
await wait(400);
await scene({ step: 'typed', value: box.value, height: Math.round(box.getBoundingClientRect().height) });
