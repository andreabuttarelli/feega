import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const here = import.meta.dirname;
const sample = join(here, 'sample');
const card = join(sample, 'src/card.rs');
const main = join(sample, 'src/main.rs');
const target = process.env.TOOL_TARGET ?? join(here, 'rsx-tool/target');
const tool = join(target, 'debug/feega-rsx');
const mirror = process.env.MIRROR ?? mkdtempSync(join(tmpdir(), 'feega-mirror-'));
const shot = process.env.SHOT ?? join(here, 'check.png');
const port = 8765;
const rounds = 5;

execFileSync('cargo', ['build', '-q', '--manifest-path', join(here, 'rsx-tool/Cargo.toml')], {
	stdio: 'inherit',
	env: { ...process.env, CARGO_TARGET_DIR: target }
});

const originals = new Map([card, main].map((file) => [file, readFileSync(file, 'utf8')]));
const children = [spawn(tool, ['mirror', sample, mirror], { stdio: 'inherit' })];
let browser;

async function timed(change, page, seen, arg) {
	const start = performance.now();
	change();
	await page.waitForFunction(seen, arg, { polling: 10, timeout: 120_000 });
	return Math.round(performance.now() - start);
}

const write = (...args) => execFileSync(tool, args);
const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];

try {
	await new Promise((done) => setTimeout(done, 500));
	children.push(
		spawn(
			process.env.DX ?? 'dx',
			['serve', '--web', '--port', `${port}`, '--open', 'false', '--interactive', 'false'],
			{ cwd: mirror, stdio: 'ignore', detached: true }
		)
	);
	browser = await chromium.launch();
	const page = await browser.newPage({ viewport: { width: 700, height: 640 } });
	const ready = performance.now();
	while (!(await page.locator('#build').count())) {
		assert(performance.now() - ready < 300_000, 'dev server never served the app');
		await page.goto(`http://127.0.0.1:${port}`).catch(() => {});
		await page.waitForSelector('#build', { timeout: 2000 }).catch(() => {});
	}

	await page.evaluate(() => {
		window.alive = true;
		document.addEventListener(
			'click',
			(event) => {
				window.picked = event.target.closest('[data-feega-loc]')?.dataset.feegaLoc;
			},
			true
		);
	});
	const pick = async (locator) => {
		await locator.click();
		return page.evaluate(() => window.picked);
	};
	const button = page.locator('button').nth(1);
	const picked = {
		title: await pick(page.locator('h1')),
		button: await pick(button),
		firstButton: await pick(page.locator('button').first()),
		card: await pick(page.locator('h2').nth(2))
	};
	console.log('picked', picked);
	assert.equal(picked.button, picked.firstButton);

	const [buttonFile, ...buttonAt] = picked.button.split(':');
	const [titleFile, ...titleAt] = picked.title.split(':');
	const hot = { class: [], text: [] };
	for (let round = 1; round <= rounds; round++) {
		const color = round % 2 ? 'bg-emerald-600' : 'bg-rose-600';
		const before = await button.evaluate((el) => getComputedStyle(el).backgroundColor);
		hot.class.push(
			await timed(
				() => write('class', join(sample, buttonFile), buttonAt.join(':'), `rounded-md px-3 py-1 text-white ${color}`),
				page,
				(old) => {
					const now = getComputedStyle(document.querySelectorAll('button')[1]).backgroundColor;
					return now !== old && now !== 'rgba(0, 0, 0, 0)';
				},
				before
			)
		);
		hot.text.push(
			await timed(
				() => write('text', join(sample, titleFile), titleAt.join(':'), `Pick a plan ${round}`),
				page,
				(text) => document.querySelector('h1').textContent === text,
				`Pick a plan ${round}`
			)
		);
	}
	assert(await page.evaluate(() => window.alive), 'hot reload reloaded the page');
	assert.equal(await pick(button), picked.button, 'the mark is lost after hot reload');
	assert.equal(
		readFileSync(card, 'utf8'),
		originals.get(card).replace('mt-2 rounded-md bg-indigo-600 px-3 py-1 text-white', 'rounded-md px-3 py-1 text-white bg-emerald-600')
	);
	assert.equal(readFileSync(main, 'utf8'), originals.get(main).replace('Pick a plan', `Pick a plan ${rounds}`));
	await page.screenshot({ path: shot });

	const full = [];
	for (let build = 2; build <= 4; build++) {
		full.push(
			await timed(
				() => writeFileSync(main, readFileSync(main, 'utf8').replace(`let build = ${build - 1};`, `let build = ${build};`)),
				page,
				(text) => document.querySelector('#build')?.textContent === text,
				`build ${build}`
			)
		);
	}

	console.log({
		hotClassMs: hot.class,
		hotTextMs: hot.text,
		fullRebuildMs: full,
		medians: { hotClass: median(hot.class), hotText: median(hot.text), full: median(full) }
	});
} finally {
	await browser?.close();
	children[0].kill();
	if (children[1]) {
		process.kill(-children[1].pid);
	}
	for (const [file, content] of originals) {
		writeFileSync(file, content);
	}
}
