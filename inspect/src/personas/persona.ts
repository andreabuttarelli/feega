export enum Device {
  Desktop = 'desktop',
  Phone = 'phone',
  Tablet = 'tablet'
}

export type Level = 1 | 2 | 3 | 4 | 5;

export type BuyerPersona = {
  slug: string;
  name: string;
  role: string;
  companyType: string;
  goals: string;
  frustrations: string;
  techSavvy: Level;
  device: Device;
  patience: Level;
  priceSensitivity: Level;
  wouldPay: string;
  notes: string;
  seed?: string;
};

export const LEVELS: Level[] = [1, 2, 3, 4, 5];
export const PERSONAS_DIR = '.feega/personas';

const FRONT = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/;
const MIDDLE_LEVEL: Level = 3;
const FALLBACK_SLUG = 'persona';

const TEXT_KEYS = { role: 'role', companyType: 'company_type', goals: 'goals', frustrations: 'frustrations', wouldPay: 'would_pay' } as const;
const LEVEL_KEYS = { techSavvy: 'tech_savvy', patience: 'patience', priceSensitivity: 'price_sensitivity' } as const;

export const avatarSeedOf = (persona: Pick<BuyerPersona, 'slug' | 'seed'>): string => persona.seed || persona.slug;

export const slugOf = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || FALLBACK_SLUG;

const levelOf = (raw: string | undefined): Level => {
  const value = Math.round(Number(raw));

  return (Number.isFinite(value) ? Math.min(Math.max(value, 1), 5) : MIDDLE_LEVEL) as Level;
};

const deviceOf = (raw: string | undefined): Device => Object.values(Device).find((one) => one === raw) ?? Device.Desktop;

function valueOf(raw: string): string {
  if (!raw.startsWith('"')) {
    return raw;
  }
  try {
    return JSON.parse(raw) as string;
  } catch {
    return raw;
  }
}

function fieldsOf(block: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const line of block.split('\n')) {
    const at = line.indexOf(':');
    if (at > 0) {
      fields[line.slice(0, at).trim()] = valueOf(line.slice(at + 1).trim());
    }
  }

  return fields;
}

export function parsePersona(slug: string, text: string): BuyerPersona | null {
  const match = FRONT.exec(text.replace(/\r\n/g, '\n'));
  if (!match) {
    return null;
  }
  const fields = fieldsOf(match[1]);
  if (!fields.name) {
    return null;
  }
  const text_ = (key: string) => fields[key] ?? '';

  return {
    slug,
    name: fields.name,
    role: text_(TEXT_KEYS.role),
    companyType: text_(TEXT_KEYS.companyType),
    goals: text_(TEXT_KEYS.goals),
    frustrations: text_(TEXT_KEYS.frustrations),
    techSavvy: levelOf(fields[LEVEL_KEYS.techSavvy]),
    device: deviceOf(fields.device),
    patience: levelOf(fields[LEVEL_KEYS.patience]),
    priceSensitivity: levelOf(fields[LEVEL_KEYS.priceSensitivity]),
    wouldPay: text_(TEXT_KEYS.wouldPay),
    notes: match[2].trim(),
    ...(fields.seed ? { seed: fields.seed } : {})
  };
}

export function serializePersona(persona: BuyerPersona): string {
  const lines = [
    `name: ${JSON.stringify(persona.name)}`,
    ...Object.entries(TEXT_KEYS).map(([field, key]) => `${key}: ${JSON.stringify(persona[field as keyof typeof TEXT_KEYS])}`),
    `device: ${persona.device}`,
    ...Object.entries(LEVEL_KEYS).map(([field, key]) => `${key}: ${persona[field as keyof typeof LEVEL_KEYS]}`),
    ...(persona.seed ? [`seed: ${JSON.stringify(persona.seed)}`] : [])
  ];

  return `---\n${lines.join('\n')}\n---\n${persona.notes.trim()}\n`;
}

const BLANK_NAME = 'New persona';

function freeName(base: string, taken: BuyerPersona[], first: string): string {
  const names = new Set(taken.map((one) => one.name));
  for (let n = 1; ; n++) {
    const name = n === 1 ? first : `${base} ${n}`;
    if (!names.has(name)) {
      return name;
    }
  }
}

export const blankPersona = (taken: BuyerPersona[]): BuyerPersona => ({ slug: '', name: freeName(BLANK_NAME, taken, BLANK_NAME), role: '', companyType: '', goals: '', frustrations: '', techSavvy: MIDDLE_LEVEL, device: Device.Desktop, patience: MIDDLE_LEVEL, priceSensitivity: MIDDLE_LEVEL, wouldPay: '', notes: '' });

export const duplicateOf = (persona: BuyerPersona, taken: BuyerPersona[]): BuyerPersona => ({ ...persona, slug: '', seed: undefined, name: freeName(`${persona.name} copy`, taken, `${persona.name} copy`) });

const SEED_LENGTH = 6;
const SEED_RADIX = 36;

export const randomSeed = (): string => Math.random().toString(SEED_RADIX).slice(2, 2 + SEED_LENGTH);
