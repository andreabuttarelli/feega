import { describe, expect, it } from 'vitest';
import { projectsOf } from './list';

const ORG = 'org-1';
const NOW = new Date('2026-12-03T10:00:00Z');
const OPENED = '2026-12-03T00:00:00.000Z';

const project = (id: string) => ({ id, org_id: ORG, name: id, framework: 'next', repo: null, branch: null, last_opened_at: OPENED, last_edited_at: null, last_edited_by: null, last_edited_by_name: null });

type Call = { table: string; in: number | null };

function stubDb(plan: { projects: number; failing?: string; delayMs?: number }) {
  const events: string[] = [];
  const calls: Call[] = [];
  const rows: Record<string, unknown[]> = { team_projects: Array.from({ length: plan.projects }, (_, index) => project(`p${index}`)) };

  const from = (table: string) => {
    const call: Call = { table, in: null };
    const chain: any = new Proxy(
      {},
      {
        get: (_target, name) => {
          if (name === 'then') {
            return (resolve: (value: unknown) => void) => {
              calls.push(call);
              events.push(`start:${table}`);
              setTimeout(() => {
                events.push(`end:${table}`);
                resolve(plan.failing === table ? { data: null, error: { message: 'TypeError: fetch failed' } } : { data: rows[table] ?? [], error: null });
              }, plan.delayMs ?? 0);
            };
          }

          return (...args: unknown[]) => {
            if (name === 'in') {
              call.in = (args[1] as unknown[]).length;
            }

            return chain;
          };
        }
      }
    );

    return chain;
  };

  return { db: { from } as never, events, calls };
}

describe('projectsOf against a slow or failing database', () => {
  it('names the table whose call failed', async () => {
    const { db } = stubDb({ projects: 2, failing: 'project_presence' });

    await expect(projectsOf(ORG, db, NOW)).rejects.toThrow(/project_presence.*fetch failed/);
  });

  it('keeps every id list short enough for a request line', async () => {
    const { db, calls } = stubDb({ projects: 250 });

    await projectsOf(ORG, db, NOW);

    const lengths = calls.flatMap((call) => (call.in === null ? [] : [call.in]));
    expect(lengths.length).toBeGreaterThan(0);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(100);
  });

  it('asks for presence, sessions and sandboxes at the same time, not one after another', async () => {
    const { db, events } = stubDb({ projects: 2, delayMs: 20 });

    await projectsOf(ORG, db, NOW);

    const firstEnd = events.findIndex((event) => event.startsWith('end:') && event !== 'end:team_projects');
    const started = events.slice(0, firstEnd).filter((event) => ['start:project_presence', 'start:share_sessions', 'start:cloud_sandboxes'].includes(event));
    expect(started).toHaveLength(3);
  });
});
