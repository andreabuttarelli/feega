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
import { pinchAsWheel } from './pinch';
import { watchErrors } from './usage-report';

const CONTENT_MODE = 'content';

watchErrors(toHost);
pinchAsWheel(window, navigator.maxTouchPoints);

const clientMode = new URLSearchParams(location.search).has(CONTENT_MODE);

const target = document.getElementById('app')!;

target.replaceChildren();
mount(clientMode ? ContentApp : App, { target });

if (!clientMode) {
  preloadScreens();
}
