import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { sweepOrphanPictures } from './sweep';

type Files = Record<string, string[]>;

function dbOf(files: Files, projects: Record<string, string[]>) {
  const removed: string[] = [];
  const db = {
    storage: {
      from: () => ({
        list: async (prefix: string) => ({
          data: prefix === '' ? Object.keys(files).map((name) => ({ name, id: null })) : files[prefix].map((name) => ({ name, id: name })),
          error: null
        }),
        remove: async (paths: string[]) => (removed.push(...paths), { error: null })
      })
    },
    from: () => {
      let org = '';
      const query = {
        select: () => query,
        eq: (_column: string, value: string) => ((org = value), query),
        in: async (_column: string, ids: string[]) => ({ data: (projects[org] ?? []).filter((id) => ids.includes(id)).map((id) => ({ id })), error: null })
      };

      return query;
    }
  } as unknown as SupabaseClient;

  return { db, removed };
}

describe('the sweep of project pictures', () => {
  it('removes the picture of a project that no longer exists', async () => {
    const { db, removed } = dbOf({ orgA: ['p1.webp', 'p2.jpg'] }, { orgA: ['p1'] });

    await sweepOrphanPictures(db);

    expect(removed).toEqual(['orgA/p2.jpg']);
  });

  it('keeps every picture whose project is still there', async () => {
    const { db, removed } = dbOf({ orgA: ['p1.webp'] }, { orgA: ['p1'] });

    await sweepOrphanPictures(db);

    expect(removed).toEqual([]);
  });

  it('removes every picture of a team that is gone', async () => {
    const { db, removed } = dbOf({ orgGone: ['p9.webp'] }, {});

    await sweepOrphanPictures(db);

    expect(removed).toEqual(['orgGone/p9.webp']);
  });
});
