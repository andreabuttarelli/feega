import { STACKS, Stack } from '../../../../cli/lib/scaffold/stacks';
import type { Files } from '../../../../cli/lib/init';
import type { Look } from '../../../../packages/home-ui/src/new-project/model';
import { shadcnTokens } from '../../../../packages/home-ui/src/new-project/shadcn';
import { FONTS, nearestWeight } from './look-fonts';
import { projectFiles } from './project-files';
import { pageCss, pageSource, sampleOf, type Tone } from './sample-page';

type Naming = Tone;

type Row = { sheet: string; tokens: (look: Look) => Record<string, string>; naming: Naming };

const FONTSOURCE = '@fontsource';
const FONTSOURCE_RANGE = '^5.0.0';
const BODY_WEIGHT = 400;
const SHADCN: Naming = { page: '--background', ink: '--foreground', surface: '--card', muted: '--muted-foreground', accent: '--primary', onAccent: '--primary-foreground', line: '--border', spot: '--chart-1' };
const PLAIN: Naming = { page: '--color-page', ink: '--color-ink', surface: '--color-surface', muted: '--color-muted', accent: '--color-accent', onAccent: '--color-on-accent', line: '--color-line', spot: '--color-spot' };

const plainTokens = (look: Look): Record<string, string> => {
  const { page, surface, ink, muted, accent, onAccent, line, spot } = look.palette;

  return {
    '--color-page': page,
    '--color-surface': surface,
    '--color-ink': ink,
    '--color-muted': muted,
    '--color-accent': accent,
    '--color-on-accent': onAccent,
    '--color-line': line,
    '--color-spot': spot,
    '--radius': `${look.radius}px`
  };
};

const shadcn = (look: Look) => shadcnTokens(look);

const ROWS: Record<Stack, Row> = {
  [Stack.ReactVite]: { sheet: 'src/index.css', tokens: shadcn, naming: SHADCN },
  [Stack.Next]: { sheet: 'app/globals.css', tokens: shadcn, naming: SHADCN },
  [Stack.SvelteKit]: { sheet: 'src/app.css', tokens: plainTokens, naming: PLAIN },
  [Stack.VueVite]: { sheet: 'src/style.css', tokens: plainTokens, naming: PLAIN },
  [Stack.Astro]: { sheet: 'src/styles/global.css', tokens: plainTokens, naming: PLAIN },
  [Stack.Nuxt]: { sheet: 'src/assets/main.css', tokens: plainTokens, naming: PLAIN }
};

export const styleSheetOf = (stack: Stack) => ROWS[stack].sheet;

const familyOf = (name: string) => `'${name}', ${FONTS[name].fallback}`;

const fontFiles = (look: Look): string[] => {
  const display = nearestWeight(look.display, look.displayWeight);
  const wanted = [
    [look.display, display],
    ...[400, 500, 600].map((weight) => [look.body, nearestWeight(look.body, weight)] as const)
  ];

  return [...new Set(wanted.map(([name, weight]) => `@import '${FONTSOURCE}/${FONTS[name].package}/${weight}.css';`))];
};

const declarations = (values: Record<string, string>) => Object.entries(values).map(([name, value]) => `  ${name}: ${value};`);

const rules = (look: Look, naming: Naming) =>
  `body {\n  background: var(${naming.page});\n  color: var(${naming.ink});\n  font-family: var(--font-body);\n  font-weight: ${BODY_WEIGHT};\n}\n\nh1, h2, h3 {\n  font-family: var(--font-display);\n  font-weight: ${nearestWeight(look.display, look.displayWeight)};\n  letter-spacing: ${look.displayTracking};\n  text-transform: ${look.displayCase};\n}\n`;

const sheetOf = (look: Look, row: Row, original: string) =>
  `${fontFiles(look).join('\n')}\n\n:root {\n${declarations({ ...row.tokens(look), '--font-display': familyOf(look.display), '--font-body': familyOf(look.body) }).join('\n')}\n}\n\n${original}\n${rules(look, row.naming)}${pageCss(look, row.naming)}`;

const packagesOf = (look: Look) => [...new Set([look.display, look.body].map((name) => `${FONTSOURCE}/${FONTS[name].package}`))];

const manifestOf = (look: Look, text: string) => {
  const manifest = JSON.parse(text) as { dependencies?: Record<string, string> };
  manifest.dependencies = { ...manifest.dependencies, ...Object.fromEntries(packagesOf(look).map((name) => [name, FONTSOURCE_RANGE])) };

  return `${JSON.stringify(manifest, null, 2)}\n`;
};

export const withDesign = (stack: Stack, look: Look, files: Files): Files => {
  const row = ROWS[stack];
  const page = STACKS[stack].page;
  const base = { ...files, ...projectFiles(stack, look, files) };

  return { ...base, [row.sheet]: sheetOf(look, row, base[row.sheet] ?? ''), [page]: pageSource(stack, sampleOf(look), base[page] ?? ''), 'package.json': manifestOf(look, base['package.json']) };
};

export const tokenList = (stack: Stack, look: Look): Record<string, string> => ({ ...ROWS[stack].tokens(look), '--font-display': familyOf(look.display), '--font-body': familyOf(look.body) });
