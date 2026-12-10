export enum Field {
  Unit = 'unit',
  Population = 'population',
  Entry = 'entry',
  Return = 'return',
  Ci = 'ci'
}

type Option = { value: string; label: string; summary: string; help: string; rpc: string | boolean };
type FieldEntry = { field: Field; arg: string; label: string; help: string; options: readonly Option[] };

export type RetentionFilters = Record<Field, string>;

export const FILTER_FIELDS: readonly FieldEntry[] = [
  {
    field: Field.Unit,
    arg: 'p_unit',
    label: 'Count',
    help: 'What one row of the chart is.',
    options: [
      { value: 'installs', label: 'Installs', summary: 'Installs', help: 'One install of the extension.', rpc: 'installs' },
      { value: 'devices', label: 'Devices', summary: 'Devices', help: 'One machine, across reinstalls. Only events that carry a device.', rpc: 'devices' }
    ]
  },
  {
    field: Field.Population,
    arg: 'p_population',
    label: 'Who',
    help: 'Which part of the population is measured.',
    options: [
      { value: 'all', label: 'Everyone', summary: 'all installs', help: 'Signed in or not.', rpc: 'all' },
      { value: 'signed_in', label: 'Signed in', summary: 'signed in', help: 'Signed in at any point of the window.', rpc: 'signed_in' },
      { value: 'anonymous', label: 'Anonymous', summary: 'anonymous', help: 'Never signed in.', rpc: 'anonymous' }
    ]
  },
  {
    field: Field.Entry,
    arg: 'p_entry',
    label: 'Becomes a user',
    help: 'The event that puts someone in a cohort. Its day is day 0.',
    options: [
      { value: 'any', label: 'First seen', summary: 'cohort from first seen', help: 'The first event of any kind.', rpc: 'any' },
      { value: 'project', label: 'Project detected', summary: 'cohort from project detected', help: 'The first real project found.', rpc: 'project' },
      { value: 'element', label: 'Element selected', summary: 'cohort from element selected', help: 'The first element picked in the app.', rpc: 'element' },
      { value: 'edit', label: 'First edit', summary: 'cohort from first edit', help: 'The first edit made.', rpc: 'edit' }
    ]
  },
  {
    field: Field.Return,
    arg: 'p_return',
    label: 'Came back',
    help: 'The event that counts as a return.',
    options: [
      { value: 'any', label: 'Any event', summary: 'return on any event', help: 'Any activity at all.', rpc: 'any' },
      { value: 'opened', label: 'Opened the editor', summary: 'return on opening the editor', help: 'The editor was opened again.', rpc: 'opened' },
      { value: 'edit', label: 'Made an edit', summary: 'return on an edit', help: 'At least one edit.', rpc: 'edit' }
    ]
  },
  {
    field: Field.Ci,
    arg: 'p_exclude_ci',
    label: 'CI runs',
    help: 'Automated runs are not people.',
    options: [
      { value: 'exclude', label: 'Excluded', summary: 'CI excluded', help: 'Events flagged as CI are dropped.', rpc: true },
      { value: 'include', label: 'Included', summary: 'CI included', help: 'Events flagged as CI count.', rpc: false }
    ]
  }
];

export const DEFAULT_FILTERS = Object.fromEntries(FILTER_FIELDS.map((entry) => [entry.field, entry.options[0].value])) as RetentionFilters;

export function parseFilters(params: URLSearchParams): RetentionFilters {
  const chosen = { ...DEFAULT_FILTERS };

  for (const entry of FILTER_FIELDS) {
    const value = params.get(entry.field);

    if (entry.options.some((option) => option.value === value)) {
      chosen[entry.field] = value as string;
    }
  }

  return chosen;
}

const optionOf = (entry: FieldEntry, filters: RetentionFilters) => entry.options.find((option) => option.value === filters[entry.field]) ?? entry.options[0];

export const rpcArgs = (filters: RetentionFilters) => Object.fromEntries(FILTER_FIELDS.map((entry) => [entry.arg, optionOf(entry, filters).rpc]));

export const isDefault = (filters: RetentionFilters) => FILTER_FIELDS.every((entry) => filters[entry.field] === DEFAULT_FILTERS[entry.field]);

export const filterQuery = (filters: RetentionFilters) => new URLSearchParams(FILTER_FIELDS.filter((entry) => filters[entry.field] !== DEFAULT_FILTERS[entry.field]).map((entry) => [entry.field, filters[entry.field]])).toString();

export function summary(filters: RetentionFilters) {
  const text = FILTER_FIELDS.map((entry) => optionOf(entry, filters).summary).join(', ');

  return text.charAt(0).toUpperCase() + text.slice(1);
}
