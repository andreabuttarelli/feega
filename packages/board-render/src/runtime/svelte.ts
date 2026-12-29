import * as svelte from 'svelte';
import * as internal from 'svelte/internal/server';
import * as server from 'svelte/server';

Object.assign(((globalThis as any).__feegaLibs ??= {}), { svelte, 'svelte/server': server, 'svelte/internal/server': internal, 'svelte/internal/disclose-version': {}, 'svelte/internal/flags/legacy': {} });
