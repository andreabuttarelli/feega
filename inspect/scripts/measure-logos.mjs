import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const bundle = await build({ entryPoints: ['src/webview/agent-logos.ts'], bundle: true, format: 'esm', write: false, external: ['../messages'], plugins: [{ name: 'm', setup(b) { b.onResolve({ filter: /messages$/ }, () => ({ path: 'm', namespace: 'm' })); b.onLoad({ filter: /.*/, namespace: 'm' }, () => ({ contents: "export const AgentId={ClaudeCode:'claude-code',Cursor:'cursor',Codex:'codex',Windsurf:'windsurf',Copilot:'copilot',Gemini:'gemini'}" })); } }] });
const code = bundle.outputFiles[0].text;
const mod = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const browser = await chromium.launch();
const page = await browser.newPage();
const logos = { ...mod.AGENT_LOGOS, ...mod.ACP_LOGOS };
const boxes = {};
for (const [key, logo] of Object.entries(logos)) {
  boxes[logo.label] = await page.evaluate(({ viewBox, path }) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', viewBox);
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', path);
    svg.appendChild(p);
    document.body.appendChild(svg);
    const b = p.getBBox();
    return { x: b.x, y: b.y, width: b.width, height: b.height };
  }, logo);
}
await browser.close();
writeFileSync('src/webview/agent-logo-boxes.json', JSON.stringify(boxes, null, 2) + '\n');
console.log(Object.keys(boxes).length);
