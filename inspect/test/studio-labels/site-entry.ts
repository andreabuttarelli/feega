import { startRuntime } from '@feega/site-overlay/runtime-core';

document.getElementById('year')!.textContent = `© ${new Date().getFullYear()}`;

const runtime = startRuntime({ doc: document, allowed: null, post: (message) => parent.postMessage(message, '*') });
window.addEventListener('message', ({ source, data, origin }) => source === parent && runtime.hear(data, origin));
