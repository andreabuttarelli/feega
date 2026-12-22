export type Variant = { name: string; props: Record<string, unknown> };

export type Area = { w?: number; h?: number };

export type AreaChange = { w?: number | null; h?: number | null };

export type ComponentSpec = { file: string; export: string; width?: number; area?: Area; variants: Variant[] };

export const MIN_AREA_PX = 24;

export type Suggestable = { name: string; kind: string; options?: (string | number | boolean)[]; default?: unknown };

const MAX_SUGGESTED = 8;
const MAX_NAME = 60;
const SELECT = 'select';
const TOGGLE = 'toggle';
const SIZE_ORDER = ['3xs', '2xs', 'xs', 'sm', 'md', 'base', 'lg', 'xl', '2xl', '3xl'];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const insideProject = (file: string): boolean => file !== '' && !file.startsWith('/') && !file.split('/').includes('..');

function variantOf(raw: unknown): Variant | null {
  if (!isRecord(raw) || typeof raw.name !== 'string' || !isRecord(raw.props)) {
    return null;
  }

  return { name: raw.name.trim().slice(0, MAX_NAME) || 'Variant', props: raw.props };
}

export function parseComponent(text: string): ComponentSpec | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(raw) || typeof raw.file !== 'string' || !insideProject(raw.file) || !Array.isArray(raw.variants)) {
    return null;
  }
  const variants = raw.variants.map(variantOf);
  if (variants.length === 0 || variants.some((one) => one === null)) {
    return null;
  }
  const width = typeof raw.width === 'number' && Number.isFinite(raw.width) && raw.width > 0 ? Math.round(raw.width) : undefined;
  const area = areaOf(raw.area);

  return { file: raw.file, export: typeof raw.export === 'string' ? raw.export : '', ...(width && { width }), ...(area && { area }), variants: variants as Variant[] };
}

const sideOf = (raw: unknown): number | undefined => (typeof raw === 'number' && Number.isFinite(raw) && raw >= MIN_AREA_PX ? Math.round(raw) : undefined);

function areaOf(raw: unknown): Area | undefined {
  if (!isRecord(raw)) {
    return undefined;
  }
  const w = sideOf(raw.w);
  const h = sideOf(raw.h);

  return w || h ? { ...(w && { w }), ...(h && { h }) } : undefined;
}

export function serializeComponent(spec: ComponentSpec): string {
  const rows = spec.variants.map((one) => `    ${JSON.stringify({ name: one.name, props: one.props })}`).join(',\n');
  const head = [`  "file": ${JSON.stringify(spec.file)}`, `  "export": ${JSON.stringify(spec.export)}`, ...(spec.width ? [`  "width": ${spec.width}`] : []), ...(spec.area ? [`  "area": ${JSON.stringify(spec.area)}`] : [])];

  return `{\n${head.join(',\n')},\n  "variants": [\n${rows}\n  ]\n}\n`;
}

export const blankComponent = (file: string, name: string, props: Record<string, unknown> = {}): ComponentSpec => ({ file, export: name, variants: [{ name: 'Default', props }] });

const freeName = (taken: string[], base: string): string => {
  const stem = base.replace(/ \d+$/, '');
  let name = stem;
  for (let n = 2; taken.includes(name); n++) {
    name = `${stem} ${n}`;
  }

  return name;
};

export function addVariant(spec: ComponentSpec, from: number): ComponentSpec {
  const source = spec.variants[from] ?? spec.variants[0];
  const name = freeName(spec.variants.map((one) => one.name), source.name);

  return { ...spec, variants: [...spec.variants, { name, props: structuredClone(source.props) }] };
}

export const setVariantProps = (spec: ComponentSpec, at: number, props: Record<string, unknown>): ComponentSpec => ({ ...spec, variants: spec.variants.map((one, index) => (index === at ? { ...one, props } : one)) });

export const renameVariant = (spec: ComponentSpec, at: number, name: string): ComponentSpec => ({ ...spec, variants: spec.variants.map((one, index) => (index === at ? { ...one, name: name.trim().slice(0, MAX_NAME) || one.name } : one)) });

export const removeVariant = (spec: ComponentSpec, at: number): ComponentSpec => (spec.variants.length <= 1 ? spec : { ...spec, variants: spec.variants.filter((_, index) => index !== at) });

export const withWidth = (spec: ComponentSpec, width: number | null): ComponentSpec => {
  const { width: _old, ...rest } = spec;

  return width && width > 0 ? { ...rest, width: Math.round(width) } : rest;
};

export function withArea(spec: ComponentSpec, change: AreaChange): ComponentSpec {
  const { area: _old, ...rest } = spec;
  const merged = { ...spec.area, ...Object.fromEntries(Object.entries(change).filter(([, side]) => side !== undefined)) } as Record<string, number | null>;
  const kept = Object.fromEntries(Object.entries(merged).filter(([, side]) => side !== null && side >= MIN_AREA_PX).map(([key, side]) => [key, Math.round(side as number)])) as Area;

  return kept.w || kept.h ? { ...rest, area: kept } : rest;
}

export const withVariants =(spec: ComponentSpec, variants: Variant[]): ComponentSpec => ({ ...spec, variants });

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function ordered(options: (string | number | boolean)[], fallback: unknown): (string | number | boolean)[] {
  const rank = (option: unknown) => SIZE_ORDER.indexOf(String(option));
  const sized = options.every((option) => rank(option) >= 0);
  const rest = options.filter((option) => option !== fallback);
  const sorted = sized ? [...rest].sort((a, b) => rank(a) - rank(b)) : rest;

  return options.includes(fallback as never) ? [fallback as never, ...sorted] : options;
}

function selectVariants(control: Suggestable): Variant[] {
  return ordered(control.options ?? [], control.default).map((option) => ({ name: capital(String(option)), props: { [control.name]: option } }));
}

function toggleVariant(control: Suggestable): Variant {
  const on = control.default !== true;

  return { name: on ? capital(control.name) : `Not ${control.name}`, props: { [control.name]: on } };
}

function unique(variants: Variant[], controls: Suggestable[]): Variant[] {
  const seen = new Set<string>();

  return variants.map((one) => {
    const owner = Object.keys(one.props)[0];
    const name = seen.has(one.name) && owner ? `${capital(owner)} ${one.name}` : one.name;
    seen.add(one.name);

    return controls.length > 1 ? { ...one, name } : one;
  });
}

export function suggestVariants(controls: Suggestable[]): Variant[] {
  const selects = controls.filter((one) => one.kind === SELECT && (one.options?.length ?? 0) > 1).flatMap(selectVariants);
  const toggles = controls.filter((one) => one.kind === TOGGLE).map(toggleVariant);
  const base: Variant[] = selects.length === 0 ? [{ name: 'Default', props: {} }] : [];

  return unique([...base, ...selects, ...toggles], controls).slice(0, MAX_SUGGESTED);
}
