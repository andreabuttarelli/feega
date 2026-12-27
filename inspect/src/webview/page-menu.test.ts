import { expect, it } from 'vitest';
import { pageMatches, pageMenu } from './page-menu';

const entry = (key: string, title?: string) => ({ key, label: key, title });

it('groups siblings by first segment, names them and keeps home first', () => {
  const rows = pageMenu([entry('/best/cms-for-sveltekit'), entry('/download', 'Download Feega'), entry('/best/cms-for-nuxt'), entry('/download/thanks'), entry('/'), entry('/legal/terms')]);

  expect(rows.map((row) => ('page' in row ? row.page.name : row.group))).toEqual(['home', 'best', 'download', 'legal / terms']);
  expect(rows[1]).toMatchObject({ own: null, pages: [{ name: 'cms for sveltekit' }, { name: 'cms for nuxt' }] });
  expect(rows[2]).toMatchObject({ own: { name: 'Download Feega' }, pages: [{ name: 'thanks' }] });
  expect(pageMatches(rows, 'sveltekit')).toMatchObject([{ name: 'cms for sveltekit', group: 'best' }]);
});
