import { insideFrame } from '../../npx/test/aim.mjs';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative as pathRelative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { siblingWorkspace } from './workspace-fixture.mts';

type Profile = {
  projects: string[];
  page: Record<string, string>;
  heading: Record<string, string>;
  pagesHave: Record<string, string[]>;
  componentsHave: Record<string, string[]>;
  layersHave: Record<string, string[]>;
  branch: Record<string, string>;
  routeFiles: Record<string, string>;
  component: Record<string, { text: string; edited: string; file: string; also: string }>;
};

const SIBLINGS: Profile = {
  projects: ['app', 'landing'],
  page: { app: '/login', landing: '/' },
  heading: { app: 'Sign in', landing: 'Ship the thing you designed' },
  pagesHave: { app: ['login', 'dashboard', 'blog'], landing: ['pricing', 'docs'] },
  componentsHave: { app: ['Badge'], landing: ['Hero'] },
  layersHave: { app: ['Main'], landing: ['Nav'] },
  branch: { app: 'feat-app', landing: 'feat-landing' },
  routeFiles: { app: 'app/src/routes/login/+page.svelte', landing: 'landing/src/routes/+page.svelte' },
  component: { app: { text: 'new', edited: 'fresh', file: 'app/src/lib/Badge.svelte', also: '/dashboard' }, landing: { text: 'Hero title', edited: 'Hero edited', file: 'landing/src/lib/Hero.svelte', also: '/pricing' } }
};

const PROFILE: Profile = process.env.PROFILE_FILE ? (JSON.parse(readFileSync(process.env.PROFILE_FILE, 'utf8')) as Profile) : SIBLINGS;

const CLI = fileURLToPath(new URL('../../npx/dist/cli.cjs', import.meta.url));
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/workspace-editor');
const FOLDER = process.env.WORKSPACE_DIR ?? siblingWorkspace();
const TAG = process.env.SHOT_TAG ?? 'siblings';
const READY_MS = Number(process.env.READY_MS ?? 120_000);
const SETTLE_MS = Number(process.env.SETTLE_MS ?? 9000);
const WRITE_MS = 4000;
const ROOT_PROJECT = '';
const ROUNDS = Number(process.env.ROUNDS ?? 3);
const LIST_MS = 90_000;
const NEW_TEXT = 'Edited in the workspace';
const IDENTITY = ['-c', 'user.name=Feega Test', '-c', 'user.email=test@feega.app'];
mkdirSync(SHOTS, { recursive: true });

const USE = (name: string, path: string) => ({ import: `import ${name} from '${path}';`, tag: `<${name} />` });

const EXTRAS: Record<string, { files: Record<string, string>; uses: Record<string, ReturnType<typeof USE>> }> = {
  app: {
    files: {
      'src/routes/blog/[slug]/+page.svelte': '<h1>Post</h1>\n',
      'src/lib/Badge.svelte': '<span class="badge">new</span>\n\n<style>\n  .badge {\n    padding: 2px 8px;\n  }\n</style>\n'
    },
    uses: { 'src/routes/login/+page.svelte': USE('Badge', '$lib/Badge.svelte'), 'src/routes/dashboard/+page.svelte': USE('Badge', '$lib/Badge.svelte') }
  },
  landing: {
    files: {
      'src/routes/docs/[...rest]/+page.svelte': '<h1>Docs</h1>\n',
      'src/lib/Hero.svelte': '<section class="hero"><h2>Hero title</h2></section>\n\n<style>\n  .hero {\n    padding: 32px;\n  }\n</style>\n'
    },
    uses: { 'src/routes/+page.svelte': USE('Hero', '$lib/Hero.svelte'), 'src/routes/pricing/+page.svelte': USE('Hero', '$lib/Hero.svelte') }
  }
};

function addExtras(folder: string) {
  if (process.env.WORKSPACE_DIR) {
    return;
  }
  for (const [repo, extra] of Object.entries(EXTRAS)) {
    const dir = join(folder, repo);
    for (const [path, text] of Object.entries(extra.files)) {
      mkdirSync(join(dir, path, '..'), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    for (const [path, use] of Object.entries(extra.uses)) {
      const text = readFileSync(join(dir, path), 'utf8');
      writeFileSync(join(dir, path), `<script>\n  ${use.import}\n</script>\n\n${use.tag}\n${text}`);
    }
    execFileSync('git', [...IDENTITY, 'add', '-A'], { cwd: dir });
    execFileSync('git', [...IDENTITY, 'commit', '-q', '-m', 'Extras'], { cwd: dir });
    execFileSync('git', ['checkout', '-q', '-b', PROFILE.branch[repo]], { cwd: dir });
  }
}

addExtras(FOLDER);

const editor = spawn(process.execPath, [CLI, FOLDER, '--open', '--no-open'], { env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
const url = await new Promise<string>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error(`no editor url:\n${output}`)), READY_MS);
  const read = (chunk: Buffer) => {
    output += String(chunk);
    const found = output.match(/Open Feega → (\S+)/)?.[1];
    if (found) {
      clearTimeout(timer);
      resolve(found);
    }
  };
  editor.stdout.on('data', read);
  editor.stderr.on('data', read);
});
console.log('editor', url, 'folder', FOLDER, 'pid', editor.pid);

const results: string[] = [];
let suffix = '';
const note = (what: string, project: string, verdict: string, detail = '') => {
  results.push(`${what}${suffix} | ${project || 'root'} | ${verdict}${detail ? ` | ${detail}` : ''}`);
  console.log('RESULT', results.at(-1));
};
const check = (what: string, project: string, ok: boolean, detail = '') => note(what, project, ok ? 'OK' : 'BROKEN', detail);
const diskText = (path: string) => {
  try {
    return readFileSync(join(FOLDER, path), 'utf8');
  } catch {
    return '';
  }
};
const flat = (text: string, max = 200) => text.replace(/\s*\n+\s*/g, ' | ').slice(0, max);

const browser = await chromium.launch({ headless: process.env.HEADED !== '1' });
try {
  const page = await browser.newPage({ viewport: { width: 2600, height: 1100 }, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300)));
  page.on('requestfailed', (r) => console.log('NET failed', r.url().slice(-120), r.failure()?.errorText));
  page.on('response', (r) => r.status() >= 400 && console.log('NET', r.status(), r.url().slice(-120)));
  await page.goto(url);
  const dismissSignIn = async () => {
    for (const name of ['Not now', 'Decide later']) {
      const later = page.getByRole('button', { name });
      if (await later.isVisible().catch(() => false)) {
        await later.click({ timeout: 3000 }).catch(() => undefined);
      }
    }
  };
  const still = (project: string, name: string) => page.screenshot({ path: join(SHOTS, `${TAG}-${project.replace(/\W+/g, '_')}-${name}.png`) });
  const clipShot = async (project: string, name: string, box: { x: number; y: number; width: number; height: number } | null, pad: number) => {
    const area = box ?? { x: 900, y: 0, width: 800, height: 60 };
    const clip = { x: Math.max(0, area.x - pad), y: Math.max(0, area.y - pad / 4), width: area.width + pad * 2, height: area.height + pad / 2 };
    await page.screenshot({ path: join(SHOTS, `${TAG}-${project.replace(/\W+/g, '_')}-${name}.png`), clip });
  };
  const frameShot = async (project: string, name: string) => {
    const frames = await page.locator('[data-testid=canvas-frame]').first().boundingBox().catch(() => null);
    await clipShot(project, name, frames, 40);
  };
  const frameOf = (key: string) => page.locator(`[data-testid=canvas-frame][data-key="${key}"]`);
  const inside = (key: string) => insideFrame(page, frameOf(key).locator('iframe').first());
  const textOf = (id: string) => page.locator(`[data-testid=${id}]`).first().innerText().catch(() => '');
  const pathOfCurrent = async () => {
    await dismissSignIn();
    await page.locator('[data-testid=project-button]').click();
    const here = await page.locator('[data-testid=project-item][disabled]').first().getAttribute('data-project');
    await page.keyboard.press('Escape');

    return here ?? '';
  };
  const switchTo = async (path: string) => {
    await page.locator('[data-testid=project-button]').click();
    await page.locator(`[data-testid=project-item][data-project="${path}"]`).click();
    await page.waitForTimeout(SETTLE_MS);
    await dismissSignIn();
  };
  const openPage = async (route: string) => {
    const segments = route.split('/').filter(Boolean);
    const list = page.locator('[data-testid=pages]');
    const leaf = list.getByText(segments.at(-1) ?? '/', { exact: true }).first();
    for (const folder of segments.slice(0, -1)) {
      if (await leaf.isVisible().catch(() => false)) {
        break;
      }
      await list.getByText(folder, { exact: true }).first().click();
      await page.waitForTimeout(500);
    }
    await leaf.click();
    await page.waitForTimeout(3000);
  };
  const live = async (key: string) => {
    const box = (await frameOf(key).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 4 });
    await frameOf(key).locator('iframe[data-ready=true]').waitFor({ state: 'attached', timeout: 40_000 }).catch(() => undefined);
    await page.waitForTimeout(2500);
  };
  const tab = async (name: string) => {
    await page.getByText(name, { exact: true }).first().click({ timeout: 5000 }).catch(() => undefined);
    await page.waitForTimeout(1200);
  };

  await page.locator('[data-testid=project-button]').waitFor({ timeout: READY_MS });
  await page.waitForTimeout(SETTLE_MS);
  await dismissSignIn();

  if (process.env.DISCOVER) {
    await page.locator('[data-testid=project-button]').click();
    console.log('PROJECTS', await page.locator('[data-testid=project-item]').evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.project)));
    console.log('PAGES', flat(await textOf('pages'), 600));
    await still('discover', 'pages');
    editor.kill('SIGTERM');
    await browser.close();
    process.exit(0);
  }

  const visit = async (project: string) => {
    const route = PROFILE.page[project];
    await tab('Pages');
    const listed = () => textOf('pages');
    let pagesLine = await listed();
    const deadline = Date.now() + LIST_MS;
    while (Date.now() < deadline && !PROFILE.pagesHave[project].every((name) => pagesLine.includes(name))) {
      await page.waitForTimeout(1000);
      pagesLine = await listed();
    }
    const pagesText = await listed();
    const missing = PROFILE.pagesHave[project].filter((name) => !pagesText.includes(name));
    check('Pages list (routes, dynamic)', project, missing.length === 0, `${missing.length ? `missing ${missing.join(',')}: ` : ''}${flat(pagesText)}`);
    const foreign = Object.entries(PROFILE.pagesHave).filter(([name]) => name !== project).flatMap(([, names]) => names).filter((name) => pagesText.includes(name) && !PROFILE.pagesHave[project].includes(name));
    check('Pages list holds no other project route', project, foreign.length === 0, foreign.join(','));
    await still(project, 'pages');

    await tab('Components');
    const componentsText = await textOf('components');
    const noComponent = PROFILE.componentsHave[project].filter((name) => !componentsText.includes(name));
    check('Components list', project, noComponent.length === 0, flat(componentsText));
    await still(project, 'components');
    await tab('Pages');

    await openPage(route);
    await frameOf(`${route}::desktop`).waitFor({ timeout: 60_000 });
    await live(`${route}::desktop`);
    const frameText = await inside(`${route}::desktop`).locator('body').innerText().catch(() => '');
    check('Frame shows this project page', project, frameText.includes(PROFILE.heading[project]), flat(frameText, 100));
    const layers = await textOf('layers');
    const noLayer = PROFILE.layersHave[project].filter((name) => !layers.includes(name));
    check('Layers', project, noLayer.length === 0, flat(layers, 160));
    await tab('Changes');
    note('Changes panel (branch, rows)', project, 'INFO', flat(await textOf('right-bar'), 260));
    await tab('Issues');
    note('Issues and Checks', project, 'INFO', flat(await textOf('right-bar'), 220));
    await tab('Style');
    await maps(project, 'the page heading', 'h1');
    PROFILE.component[project] && (await maps(project, 'a component element', `text=${PROFILE.component[project].text}`, pathRelative(project, PROFILE.component[project].file)));
    (await inside(`${route}::desktop`).locator('img').count().catch(() => 0)) > 0 && (await maps(project, 'an image', 'img'));
  };

  const typeInto = async (project: string, shown: string, text: string, shotName: string | null) => {
    const route = PROFILE.page[project];
    const key = `${route}::desktop`;
    await live(key);
    const card = (await frameOf(key).boundingBox())!;
    await page.mouse.click(card.x + card.width / 2, card.y + card.height / 2);
    await page.locator('[data-testid=frame-edit]').click({ timeout: 8000 }).catch(() => undefined);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(SETTLE_MS);
    await live(key);
    const box = (await inside(key).getByText(shown, { exact: true }).locator("visible=true").first().boundingBox())!;
    const x = box.x + 6;
    const y = box.y + box.height / 2;
    await page.mouse.click(x, y);
    await page.waitForTimeout(1500);
    shotName && (await still(project, `${shotName}-before`));
    let editable = 0;
    for (let attempt = 0; attempt < 3 && editable === 0; attempt++) {
      await page.mouse.dblclick(x, y);
      await page.waitForTimeout(1500);
      editable = await inside(key).locator('[contenteditable]').count();
    }
    if (editable > 0) {
      await page.keyboard.press('Meta+A');
      await page.keyboard.type(text);
      await page.keyboard.press('Enter');
    }
    await page.waitForTimeout(WRITE_MS);
    shotName && (await still(project, `${shotName}-after`));

    return editable > 0;
  };
  const frameText = (project: string) => inside(`${PROFILE.page[project]}::desktop`).locator('body').innerText().catch(() => '');

  const editText = async (project: string) => {
    const editable = await typeInto(project, PROFILE.heading[project], NEW_TEXT, 'edit');
    check('Text becomes editable on double click', project, editable);
    const file = PROFILE.routeFiles[project];
    check('Text edit lands in this project source', project, diskText(file).includes(NEW_TEXT), file);
    const leaked = PROFILE.projects.filter((name) => name !== project && diskText(PROFILE.routeFiles[name]).includes(NEW_TEXT));
    check('Edit did not touch another project', project, leaked.length === 0, leaked.join(','));
    const framed = await frameText(project);
    check('Frame updates live after the edit', project, framed.includes(NEW_TEXT), flat(framed, 100));
    await page.keyboard.press('Escape');
    await page.keyboard.press('Meta+Z');
    await page.waitForTimeout(WRITE_MS);
    check('Undo restores the source', project, !diskText(file).includes(NEW_TEXT) && diskText(file).includes(PROFILE.heading[project]), file);
  };

  const editComponent = async (project: string) => {
    const part = PROFILE.component[project];
    if (!part) {
      return;
    }
    const editable = await typeInto(project, part.text, part.edited, 'component');
    check('Component text becomes editable', project, editable);
    check('Component edit lands in the component file', project, diskText(part.file).includes(part.edited), part.file);
    await tab('Pages');
    await openPage(part.also);
    await frameOf(`${part.also}::desktop`).waitFor({ timeout: 60_000 });
    await live(`${part.also}::desktop`);
    const other = await inside(`${part.also}::desktop`).locator('body').innerText().catch(() => '');
    check('Component edit updates the instance on another page', project, other.includes(part.edited), `${part.also}: ${flat(other, 90)}`);
    await openPage(PROFILE.page[project]);
    await page.waitForTimeout(2500);
    await page.keyboard.press('Escape');
    await page.getByTitle('Undo (⌘Z)').click();
    await page.waitForTimeout(WRITE_MS);
    check('Undo restores the component', project, diskText(part.file).includes(part.text) && !diskText(part.file).includes(part.edited), part.file);
  };

  const srcOf = (key: string, selector: string) =>
    inside(key)
      .locator(selector)
      .first()
      .evaluate((el) => el.closest('[data-feega-src]')?.getAttribute('data-feega-src') ?? '')
      .catch(() => '');
  const ownsSource = (project: string, src: string) => src !== '' && existsSync(join(FOLDER, project === ROOT_PROJECT ? '' : project, src.split(':')[0]));
  const maps = async (project: string, what: string, selector: string, expected?: string) => {
    const key = `${PROFILE.page[project]}::desktop`;
    const src = await srcOf(key, selector);
    const file = src.split(':')[0];
    check(`Source map: ${what} resolves into this project`, project, ownsSource(project, src) && (expected === undefined || file === expected), `${src}${expected ? ` (want ${expected})` : ''}`);
  };

  const styleEdit = async (project: string) => {
    const file = PROFILE.routeFiles[project];
    const before = diskText(file);
    const key = `${PROFILE.page[project]}::desktop`;
    await live(key);
    const box = (await inside(key).getByText(PROFILE.heading[project], { exact: true }).locator("visible=true").first().boundingBox().catch(() => null)) as { x: number; y: number; width: number; height: number } | null;
    if (!box) {
      note('Style property edit lands in this project source', project, 'BROKEN', 'heading not found');
      return;
    }
    await page.mouse.click(box.x + 6, box.y + box.height / 2);
    await page.waitForTimeout(1500);
    const field = page.locator('[data-testid=right-bar]').locator('xpath=.//*[normalize-space(text())="Size"][following::input][1]/following::input[1]').last();
    const typed = await field.fill('29', { timeout: 6000 }).then(() => true, () => false);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(WRITE_MS);
    const after = diskText(file);
    check('Style property edit lands in this project source', project, typed && after !== before && after.includes('29'), `${file}${typed ? '' : ' (size field not found)'}`);
    const leaked = PROFILE.projects.filter((name) => name !== project && diskText(PROFILE.routeFiles[name]).includes('29px'));
    check('Style edit did not touch another project', project, leaked.length === 0, leaked.join(','));
    await page.keyboard.press('Escape');
    await page.getByTitle('Undo (⌘Z)').click();
    await page.waitForTimeout(WRITE_MS);
    check('Undo restores the style', project, diskText(file) === before, file);
  };

  const crossUndo = async () => {
    const [first, second] = PROFILE.projects;
    const FIRST_TEXT = 'First project edit';
    const SECOND_TEXT = 'Second project edit';
    if ((await pathOfCurrent()) !== first) {
      await switchTo(first);
    }
    await tab('Pages');
    await openPage(PROFILE.page[first]);
    await typeInto(first, PROFILE.heading[first], FIRST_TEXT, null);
    await switchTo(second);
    await tab('Pages');
    await openPage(PROFILE.page[second]);
    await typeInto(second, PROFILE.heading[second], SECOND_TEXT, null);
    check('Both edits written', 'both', diskText(PROFILE.routeFiles[first]).includes(FIRST_TEXT) && diskText(PROFILE.routeFiles[second]).includes(SECOND_TEXT));
    await page.keyboard.press('Escape');
    await page.keyboard.press('Meta+Z');
    await page.waitForTimeout(WRITE_MS);
    check('Undo 1 reverts the newest edit, here', second, !diskText(PROFILE.routeFiles[second]).includes(SECOND_TEXT) && diskText(PROFILE.routeFiles[first]).includes(FIRST_TEXT));
    const seen = new Set<string>();
    let caught = false;
    const watching = (async () => {
      for (let tick = 0; tick < 240 && !caught; tick++) {
        for (const text of await page.locator('[role=status]').allInnerTexts().catch(() => [] as string[])) {
          seen.add(text.trim());
          if (/^Undid/.test(text.trim()) && !caught) {
            caught = true;
            await clipShot('cross-project', 'undo-toast', await page.locator('[role=status]:has-text("Undid")').first().boundingBox().catch(() => null), 220);
          }
        }
        await page.waitForTimeout(250);
      }
    })();
    await page.keyboard.press('Meta+Z');
    await watching;
    const toastText = [...seen].find((text) => /^Undid/.test(text)) ?? [...seen].join(' / ');
    await page.waitForTimeout(1200);
    await frameShot('cross-project', 'undo-highlight');
    check('Toast names what was undone, where', first, /^Undid: .* on .* · .* \(/.test(toastText), toastText);
    await page.waitForTimeout(WRITE_MS + SETTLE_MS);
    const here = await pathOfCurrent();
    check('Undo 2 reverts the other project', first, !diskText(PROFILE.routeFiles[first]).includes(FIRST_TEXT));
    check('Undo 2 moved the editor to that project', first, here === first, `now in ${here}`);
    await still('cross-project', 'undo-arrived');
    await page.keyboard.press('Meta+Shift+Z');
    await page.waitForTimeout(WRITE_MS);
    check('Redo 1 reapplies the oldest undone edit, there', first, diskText(PROFILE.routeFiles[first]).includes(FIRST_TEXT));
    await page.keyboard.press('Meta+Shift+Z');
    await page.waitForTimeout(WRITE_MS + SETTLE_MS);
    check('Redo 2 reapplies the other project edit', second, diskText(PROFILE.routeFiles[second]).includes(SECOND_TEXT), `now in ${await pathOfCurrent()}`);
    await still('cross-project', 'redo-arrived');
  };

  for (const project of PROFILE.projects) {
    if ((await pathOfCurrent()) !== project) {
      await switchTo(project);
    }
    await visit(project);
  }
  suffix = ' (back again)';
  for (const project of PROFILE.projects) {
    if ((await pathOfCurrent()) !== project) {
      await switchTo(project);
    }
    await visit(project);
    await editText(project);
    await styleEdit(project);
    await editComponent(project);
  }
  for (let round = 1; round <= ROUNDS; round++) {
    suffix = ` (round ${round})`;
    for (const project of [...PROFILE.projects].reverse()) {
      if ((await pathOfCurrent()) !== project) {
        await switchTo(project);
      }
      await tab('Pages');
      await openPage(PROFILE.page[project]);
      await live(`${PROFILE.page[project]}::desktop`);
      await maps(project, 'the page heading', 'h1');
      PROFILE.component[project] && (await maps(project, 'a component element', `text=${PROFILE.component[project].text}`, pathRelative(project, PROFILE.component[project].file)));
    }
  }
  suffix = '';
  await crossUndo();
  console.log(results.join('\n'));
} catch (error) {
  const pages = browser.contexts().flatMap((context) => context.pages());
  await pages[0]?.screenshot({ path: join(SHOTS, `${TAG}-failure.png`) }).catch(() => undefined);
  throw error;
} finally {
  await browser.close();
  editor.kill('SIGTERM');
}
