import { mount } from 'svelte';
import App from './App.svelte';
import ContentApp from './ContentApp.svelte';
import { docRequestOf } from './diagram-page';
import './theme.css';
import './shell-tokens.css';
import './chat-layout.css';
import './desk-frame.css';
import './panels-chat.css';
import { toHost } from './host';
import { preloadScreens } from './lazy-screens';
import { watchChatIntent } from './chat-intent';
import { pinchAsWheel } from './pinch';
import { watchErrors } from './usage-report';

const CONTENT_MODE = 'content';

watchErrors(toHost);
pinchAsWheel(window, navigator.maxTouchPoints);
watchChatIntent(document, toHost);

const clientMode = new URLSearchParams(location.search).has(CONTENT_MODE);
const docMode = docRequestOf(location.search);

const target = document.getElementById('app')!;

target.replaceChildren();
if (docMode) {
  void import('./DocApp.svelte').then(({ default: DocApp }) => mount(DocApp, { target, props: docMode }));
} else {
  mount(clientMode ? ContentApp : App, { target });
}

if (!clientMode && !docMode) {
  preloadScreens();
}
