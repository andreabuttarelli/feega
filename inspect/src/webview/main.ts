import { mount } from 'svelte';
import App from './App.svelte';
import ContentApp from './ContentApp.svelte';
import './theme.css';
import './shell-tokens.css';
import './chat-layout.css';
import './desk-frame.css';
import './panels-chat.css';
import { toHost } from './host';
import { preloadScreens } from './lazy-screens';
import { watchChatIntent } from './chat-intent';
import { pinchAsWheel } from './pinch';
import { BLOCKERS_GLOBAL, blockersOf } from './rest-blockers';
import { watchErrors } from './usage-report';

const CONTENT_MODE = 'content';

watchErrors(toHost);
pinchAsWheel(window, navigator.maxTouchPoints);
watchChatIntent(document, toHost);
Object.assign(window, { [BLOCKERS_GLOBAL]: () => blockersOf(document) });

const clientMode = new URLSearchParams(location.search).has(CONTENT_MODE);

const target = document.getElementById('app')!;

target.replaceChildren();
mount(clientMode ? ContentApp : App, { target });

if (!clientMode) {
  preloadScreens();
}
