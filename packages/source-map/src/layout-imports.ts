export const ROOT_LAYOUTS = [
  'src/routes/+layout.svelte',
  'src/app/layout.tsx',
  'src/app/layout.jsx',
  'app/layout.tsx',
  'app/layout.jsx',
  'src/app.vue',
  'app.vue',
  'src/main.tsx',
  'src/main.jsx',
  'src/main.ts',
  'src/main.js',
  'src/layouts/Layout.astro',
  'src/layouts/BaseLayout.astro'
];
const STYLE_IMPORT = /^[ \t]*import\s+['"]((?:@fontsource(?:-variable)?\/[^'"]+)|[^'"]+\.(?:css|scss|sass|less|pcss|styl))['"]/gm;
const RELATIVE = /^\.{1,2}\//;

const joinedDir = (file: string, spec: string): string => {
  const parts: string[] = [];
  for (const part of [...file.split('/').slice(0, -1), ...spec.split('/')]) {
    if (part === '..') {
      parts.pop();
      continue;
    }
    if (part && part !== '.') {
      parts.push(part);
    }
  }

  return `/${parts.join('/')}`;
};

export function styleImportsOf(code: string, layoutFile: string): string[] {
  return [...code.matchAll(STYLE_IMPORT)].map(([, spec]) => (RELATIVE.test(spec) ? joinedDir(layoutFile, spec) : spec));
}
