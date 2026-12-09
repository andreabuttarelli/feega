import { svelte } from '/Users/andreabuttarelli/Documents/GitHub/dazero/node_modules/@sveltejs/vite-plugin-svelte/src/index.js';
import { createServer } from '/Users/andreabuttarelli/Documents/GitHub/dazero/node_modules/vite/dist/node/index.js';
const server = await createServer({ root: '/private/tmp/social/studio', configFile: false, plugins: [svelte()], server: { port: 4821, fs: { strict: false } }, logLevel: 'error' });
await server.listen();
console.log('studio on 4821');
