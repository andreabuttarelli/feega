(() => {
  if (window !== window.top) {
    return;
  }
  window.name = NAME;
  const held = () => Promise.reject(new DOMException('Held on the canvas', 'NotAllowedError'));
  ['read', 'readText', 'write', 'writeText'].forEach((name) => window.Clipboard && (Clipboard.prototype[name] = held));
  ['requestFullscreen', 'webkitRequestFullscreen'].forEach((name) => (Element.prototype[name] = held));
  const post = (message) => window.webkit.messageHandlers.feegaPages.postMessage(message);
  const editor = { postMessage: (data) => post({ act: 'up', data: JSON.stringify(data) }) };
  Object.defineProperty(window, 'parent', { configurable: true, get: () => editor });
  window.feegaDown = (data, origin) => {
    if (origin !== location.origin) {
      return;
    }
    const event = new MessageEvent('message', { data, origin });
    Object.defineProperty(event, 'source', { value: editor });
    window.dispatchEvent(event);
  };
  const writable = (node) => node instanceof Element && node.matches('input, textarea, select, [contenteditable]:not([contenteditable=false])');
  document.addEventListener('focusin', (event) => writable(event.target) && post({ act: 'focus' }));
})();
