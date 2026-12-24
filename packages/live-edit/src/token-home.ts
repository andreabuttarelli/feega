import type { FileChange, ReadFile } from './files';

export type Home = { path: string; wire: FileChange };

type Place = { entries: string[]; marker?: string; sheet: (entry: string) => string; wired: (before: string, sheet: string) => string; made?: (sheet: string) => string };

const siblingOf = (entry: string, name: string) => `${entry.slice(0, entry.lastIndexOf('/') + 1)}${name}`;

const importOf = (name: string) => `import './${name}';\n`;

const prepended = (before: string, line: string) => `${line}${before}`;

const SCRIPT_OPEN = /<script[^>]*>\n?/;

function intoScript(before: string, line: string): string {
  const found = SCRIPT_OPEN.exec(before);
  if (!found) {
    return `<script>\n  ${line}</script>\n\n${before}`;
  }
  const end = found.index + found[0].length;

  return `${before.slice(0, end)}  ${line}${before.slice(end)}`;
}

const SVELTE_LAYOUT = (line: string) => `<script>\n  ${line}  let { children } = $props();\n</script>\n\n{@render children()}\n`;

const PLACES: Place[] = [
  {
    entries: ['src/routes/+layout.svelte'],
    marker: 'svelte.config.js',
    sheet: () => 'src/app.css',
    wired: (before) => intoScript(before, "import '../app.css';\n"),
    made: () => SVELTE_LAYOUT("import '../app.css';\n")
  },
  { entries: ['src/app/layout.tsx', 'app/layout.tsx', 'src/app/layout.jsx', 'app/layout.jsx'], sheet: (entry) => siblingOf(entry, 'globals.css'), wired: (before) => prepended(before, importOf('globals.css')) },
  { entries: ['src/main.tsx', 'src/main.jsx', 'src/main.ts', 'src/main.js'], sheet: () => 'src/index.css', wired: (before) => prepended(before, importOf('index.css')) }
];

const LAYOUT_OF_SVELTEKIT = 'src/routes/+layout.svelte';

const MARKERS = ['svelte.config.js', 'svelte.config.ts'];

async function kitMarked(read: ReadFile): Promise<boolean> {
  for (const marker of MARKERS) {
    if ((await read(marker)) !== null) {
      return true;
    }
  }

  return false;
}

export async function homeOf(read: ReadFile): Promise<Home | null> {
  for (const place of PLACES) {
    for (const entry of place.entries) {
      const before = await read(entry);
      if (before === null) {
        continue;
      }
      const path = place.sheet(entry);

      return { path, wire: { path: entry, before, after: place.wired(before, path) } };
    }
  }
  if (await kitMarked(read)) {
    const made = PLACES[0].made!('src/app.css');

    return { path: 'src/app.css', wire: { path: LAYOUT_OF_SVELTEKIT, before: '', after: made } };
  }

  return null;
}
