import * as svelte from 'svelte';
import * as client from 'svelte/internal/client';
import 'svelte/internal/flags/legacy';

Object.assign(((window as any).__feegaLibs ??= {}), { svelte, 'svelte/internal/client': client, 'svelte/internal/disclose-version': {}, 'svelte/internal/flags/legacy': {} });
