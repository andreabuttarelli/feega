import { ANY_EVENT, type Assignment } from '../../../../inspect/src/host/events/app-event';
import type { TriggerPort } from '../app-events/trigger-port';
import { RULES } from './rules';
import type { Watch } from './store';

type Schema = { required?: unknown };

const REPO_FIELDS = ['owner', 'repo'] as const;

function filled(schema: unknown, repo: string | null, given: Record<string, unknown>): Record<string, unknown> | null {
  const required = (schema as Schema | null)?.required;
  const needed = Array.isArray(required) ? (required as string[]) : [];
  const [owner, name] = repo?.split('/') ?? [];
  const fromProject: Record<string, unknown> = { ...(owner && name && Object.fromEntries(REPO_FIELDS.map((field, at) => [field, [owner, name][at]]))) };
  const config = { ...Object.fromEntries(needed.filter((field) => field in fromProject).map((field) => [field, fromProject[field]])), ...given };

  return needed.every((field) => field in config) ? config : null;
}

export async function watchesFor(port: TriggerPort, apps: string[], repo: string | null, assignments: Assignment[]): Promise<Watch[]> {
  const toolkits = [...new Set([...apps, ...assignments.map((one) => one.app)])];
  const kinds = await port.kinds(toolkits);

  return toolkits.flatMap((toolkit) => {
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
      const config = asked.some((one) => one.slug === kind.slug) ? null : filled(kind.config, repo, {});

      return config ? [{ toolkit, slug: kind.slug, config }] : [];
    });

    return [...asked, ...open.slice(0, RULES.triggersPerApp)];
  });
}
