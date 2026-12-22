import { mount } from 'svelte';
import '../../../src/lib/i18n/index.ts';
import '../../../src/app.css';
import '../../../src/lib/app/desktop-look.css';
import EnvVars from '../../../src/lib/components/app/EnvVars.svelte';

mount(EnvVars, { target: document.getElementById('app')!, props: { project: '33333333-3333-4333-8333-333333333333', editor: true } });
document.body.classList.add('fd');
document.body.style.padding = '24px';
