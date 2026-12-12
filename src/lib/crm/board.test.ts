import { describe, expect, it } from 'vitest';
import { Stage } from './stages';
import { dueByToday, filterContacts, isOverdue, sortByNextAction } from './board';
import { contact } from './fixtures';

describe('sortByNextAction', () => {
  it('puts the earliest action first and contacts without one last', () => {
    const rows = [contact({ id: 'c', nextActionAt: null }), contact({ id: 'b', nextActionAt: '2026-12-20' }), contact({ id: 'a', nextActionAt: '2026-12-10' })];

    expect(sortByNextAction(rows).map((row) => row.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('overdue and due today', () => {
  it('flags an action before today as overdue and today as not', () => {
    expect(isOverdue(contact({ nextActionAt: '2026-12-11' }), '2026-12-12')).toBe(true);
    expect(isOverdue(contact({ nextActionAt: '2026-12-12' }), '2026-12-12')).toBe(false);
    expect(isOverdue(contact({ nextActionAt: null }), '2026-12-12')).toBe(false);
  });

  it('lists actions due today or overdue, leaving out paying and lost contacts', () => {
    const rows = [
      contact({ id: 'late', nextActionAt: '2026-12-01' }),
      contact({ id: 'today', nextActionAt: '2026-12-12' }),
      contact({ id: 'later', nextActionAt: '2026-12-13' }),
      contact({ id: 'lost', nextActionAt: '2026-12-01', stage: Stage.Lost }),
      contact({ id: 'paying', nextActionAt: '2026-12-01', stage: Stage.Paying })
    ];

    expect(dueByToday(rows, '2026-12-12').map((row) => row.id)).toEqual(['late', 'today']);
  });
});

describe('filterContacts', () => {
  const rows = [
    contact({ id: 'a', name: 'Marta Rossi', company: 'Studio Nove', stage: Stage.Lead, tags: ['agency', 'it'], score: 5 }),
    contact({ id: 'b', name: 'John Doe', company: 'Pixel Co', stage: Stage.Replied, tags: ['agency'], score: 2 }),
    contact({ id: 'c', name: 'Ana', company: 'Solo', stage: Stage.Replied, tags: [], score: null, email: 'ana@solo.dev' })
  ];
  const ids = (filters: Parameters<typeof filterContacts>[1]) => filterContacts(rows, filters).map((row) => row.id);

  it('filters by stage, tag and minimum score', () => {
    expect(ids({ stage: Stage.Replied })).toEqual(['b', 'c']);
    expect(ids({ tag: 'it' })).toEqual(['a']);
    expect(ids({ minScore: 3 })).toEqual(['a']);
  });

  it('searches name, company, email and tags without caring about case', () => {
    expect(ids({ search: 'nove' })).toEqual(['a']);
    expect(ids({ search: 'ANA@' })).toEqual(['c']);
    expect(ids({ search: 'agency' })).toEqual(['a', 'b']);
  });

  it('combines filters', () => {
    expect(ids({ stage: Stage.Replied, tag: 'agency' })).toEqual(['b']);
  });
});
