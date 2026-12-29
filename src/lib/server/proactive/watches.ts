import { ANY_EVENT, type Assignment } from '../../../../inspect/src/host/events/app-event';
import type { TriggerPort } from '../app-events/trigger-port';
import { RULES } from './rules';
import type { Watch } from './store';

type Schema = { required?: unknown; properties?: Record<string, { title?: string } | undefined> };

const REPO_FIELDS = ['owner', 'repo'] as const;

function requiredOf(schema: unknown): string[] {
  const required = (schema as Schema | null)?.required;

  return Array.isArray(required) ? (required as string[]) : [];
}

function labelOf(schema: unknown, field: string): string {
  const title = (schema as Schema | null)?.properties?.[field]?.title ?? field;

  return title.replace(/[\s_-]*\bids?$|_ids?$/i, '').replace(/[_-]+/g, ' ').trim().toLowerCase() || field;
}

const chosenFor = (schema: unknown, given: Record<string, string> = {}): Record<string, string> => Object.fromEntries(requiredOf(schema).flatMap((field) => (field in given ? [[field, given[field]]] : [])));

function filled(schema: unknown, repo: string | null, given: Record<string, unknown>): Record<string, unknown> | null {
  const needed = requiredOf(schema);
  const [owner, name] = repo?.split('/') ?? [];
  const fromProject: Record<string, unknown> = { ...(owner && name && Object.fromEntries(REPO_FIELDS.map((field, at) => [field, [owner, name][at]]))) };
  const config = { ...Object.fromEntries(needed.filter((field) => field in fromProject).map((field) => [field, fromProject[field]])), ...given };

  return needed.every((field) => field in config) ? config : null;
}

export type Choices = Record<string, Record<string, string>>;

export type Need = { app: string; fields: string[]; labels: string[] };

export type Following = { watches: Watch[]; needs: Need[]; silent: string[] };

export async function followingOf(port: TriggerPort, apps: string[], repo: string | null, assignments: Assignment[], choices: Choices = {}): Promise<Following> {
  const toolkits = [...new Set([...apps, ...assignments.map((one) => one.app)])];
  const kinds = await port.kinds(toolkits);

  const watches = toolkits.flatMap((toolkit) => {
    const mine = kinds.filter((kind) => kind.toolkit === toolkit);
    const named = assignments.filter((one) => one.app === toolkit);
    const asked = named.flatMap((one) => {
      const kind = mine.find((each) => each.slug === one.event);
      const config = kind ? filled(kind.config, repo, one.config) : null;

      return config ? [{ toolkit, slug: one.event, config }] : [];
    });
    if (!apps.includes(toolkit) && !named.some((one) => one.event === ANY_EVENT)) {
      return asked;
    }
    const open = mine.flatMap((kind) => {
      const config = asked.some((one) => one.slug === kind.slug) ? null : filled(kind.config, repo, chosenFor(kind.config, choices[toolkit]));

      return config ? [{ toolkit, slug: kind.slug, config }] : [];
    });

    return [...asked, ...open.slice(0, RULES.triggersPerApp)];
  });
  const unwatched = apps.filter((app) => !watches.some((one) => one.toolkit === app));
  const needs = unwatched.flatMap((app) => {
    const kind = kinds.find((each) => each.toolkit === app);

    return kind ? [{ app, fields: requiredOf(kind.config), labels: requiredOf(kind.config).map((field) => labelOf(kind.config, field)) }] : [];
  });

  return { watches, needs, silent: unwatched.filter((app) => !kinds.some((kind) => kind.toolkit === app)) };
}
