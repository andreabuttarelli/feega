import type { PageRoute } from '../host/page-route';
import { ReviewStatus, type ReviewNote } from '../personas/reviews';
import { Severity as Friction } from './swarm-scenario';

export enum HubSection {
  Flow = 'flow',
  Personas = 'personas',
  Checks = 'checks',
  Content = 'content',
  Changes = 'changes'
}

export enum Tone {
  Quiet = 'quiet',
  Notice = 'notice',
  Alert = 'alert'
}

export type HubRow = { section: HubSection; label: string; summary: string; tone: Tone; empty: boolean };

export type HubField = { at: string; value: string };

export type HubFacts = {
  route: string;
  pages: PageRoute[];
  notes: ReviewNote[];
  findings: number;
  issues: { errors: number; total: number; checked: boolean };
  fields: HubField[];
  changes: { files: string[] }[];
};

const LABEL: Record<HubSection, string> = {
  [HubSection.Flow]: 'Flow',
  [HubSection.Personas]: 'Personas',
  [HubSection.Checks]: 'Checks',
  [HubSection.Content]: 'Content',
  [HubSection.Changes]: 'Changes'
};

const COLUMN = /(:\d+){1,2}$/;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

const row = (section: HubSection, summary: string, tone: Tone, empty: boolean): HubRow => ({ section, label: LABEL[section], summary, tone, empty });

function flowRow({ route, pages }: HubFacts): HubRow {
  const here = pages.find((page) => page.route === route);
  const out = new Set(here?.links ?? []).size;
  const into = pages.filter((page) => page.route !== route && page.links?.includes(route)).length;
  const states = here?.states?.length ?? 0;
  if (out + into + states === 0) {
    return row(HubSection.Flow, 'Not linked yet', Tone.Quiet, true);
  }

  return row(HubSection.Flow, `${into} in · ${out} out · ${plural(states, 'state')}`, Tone.Quiet, false);
}

function personasRow({ route, notes }: HubFacts): HubRow {
  const open = notes.filter((note) => note.route === route && note.status !== ReviewStatus.Resolved);
  const blockers = open.filter((note) => note.severity === Friction.Blocker).length;
  if (open.length === 0) {
    return row(HubSection.Personas, 'No verdicts yet', Tone.Quiet, true);
  }

  return row(HubSection.Personas, `${plural(open.length, 'note')}${blockers ? ` · ${plural(blockers, 'blocker')}` : ''}`, blockers ? Tone.Alert : Tone.Notice, false);
}

function checksRow({ findings, issues }: HubFacts): HubRow {
  const total = findings + issues.total;
  if (total > 0) {
    return row(HubSection.Checks, `${total} to fix${issues.errors ? ` · ${plural(issues.errors, 'error')}` : ''}`, issues.errors ? Tone.Alert : Tone.Notice, false);
  }

  return issues.checked ? row(HubSection.Checks, 'All clear', Tone.Quiet, false) : row(HubSection.Checks, 'Not checked yet', Tone.Quiet, true);
}

function contentRow({ fields }: HubFacts): HubRow {
  if (fields.length === 0) {
    return row(HubSection.Content, 'No bound fields', Tone.Quiet, true);
  }
  const blank = fields.filter((field) => field.value.trim() === '').length;

  return row(HubSection.Content, `${plural(fields.length, 'field')} · ${blank} empty`, blank ? Tone.Notice : Tone.Quiet, false);
}

function changesRow({ route, pages, changes }: HubFacts): HubRow {
  const file = pages.find((page) => page.route === route)?.file;
  const touching = file ? changes.filter((change) => change.files.includes(file)).length : 0;

  return touching ? row(HubSection.Changes, `${touching} uncommitted`, Tone.Notice, false) : row(HubSection.Changes, 'Nothing changed', Tone.Quiet, true);
}

export const hubRows = (facts: HubFacts): HubRow[] => [flowRow(facts), personasRow(facts), checksRow(facts), contentRow(facts), changesRow(facts)];

export const fieldsOnPage = (fields: HubField[], pageFile: string | undefined): HubField[] => (pageFile ? fields.filter((field) => field.at.replace(COLUMN, '') === pageFile) : []);
