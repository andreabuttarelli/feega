import { Lang, plainTitle } from './titles';

export type Ask = (prompt: string) => Promise<string | null>;

export type Item = { id: string; diff: string; pages: string[]; files: string[] };

export type Words = { title: string; line: string };

export const DIFF_CHARS = 600;
export const MAX_ITEMS = 20;
export const MAX_TITLE_WORDS = 5;

const FILE_LIKE = /[\\/]|\.\w{1,5}$/;

export const plainWords = (item: Pick<Item, 'pages' | 'files'>, lang: Lang = Lang.En): Words => ({ title: plainTitle(item.pages, item.files, lang), line: '' });

export function acceptable(words: Partial<Words> | undefined): words is Words {
  const title = words?.title?.trim() ?? '';
  const count = title.split(/\s+/).filter(Boolean).length;

  return count >= 1 && count <= MAX_TITLE_WORDS && !FILE_LIKE.test(title) && typeof words?.line === 'string';
}

export function promptOf(items: Item[], speaks: string): string {
  const parts = items.slice(0, MAX_ITEMS).map((item) => `### ${item.id}\npages: ${item.pages.join(', ') || '-'}\nfiles: ${item.files.slice(0, 8).join(', ')}\n${item.diff.slice(0, DIFF_CHARS)}`);

  return [
    'Give each change below a title of 2 to 5 words and one short line in the style of a changelog, no file names.',
    `Write in the language of this sample: "${speaks.slice(0, 120)}".`,
    'Answer only with a JSON array: [{"id":"...","title":"...","line":"..."}].',
    ...parts
  ].join('\n\n');
}

export type Setting = { allowed: boolean; speaks: string; lang?: Lang };

export async function retitle(items: Item[], ask: Ask | null, setting: Setting): Promise<Record<string, Words>> {
  const plain = Object.fromEntries(items.map((item) => [item.id, plainWords(item, setting.lang)]));
  if (!ask || !setting.allowed || items.length === 0) {
    return plain;
  }
  const answer = await ask(promptOf(items, setting.speaks)).catch(() => null);
  const found = answer?.match(/\[[\s\S]*\]/)?.[0];
  if (!found) {
    return plain;
  }
  try {
    const rows = JSON.parse(found) as Partial<Words & { id: string }>[];
    const given = Object.fromEntries(rows.filter((one) => one.id && acceptable(one)).map((one) => [one.id!, { title: one.title!.trim(), line: one.line!.trim() }]));

    return { ...plain, ...given };
  } catch {
    return plain;
  }
}
