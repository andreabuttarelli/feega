import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PERSONAS_DIR, parsePersona, serializePersona, slugOf, type BuyerPersona } from '../personas/persona';
import { watchFeega } from './feega-watch';

const EXTENSION = '.md';
const SLUG = /^[a-z0-9-]+$/;

const inPersonas = (name: string) => name.startsWith(`${PERSONAS_DIR}/`) && name.endsWith(EXTENSION);

export function personasStore(root: string) {
  const dir = join(root, PERSONAS_DIR);

  async function list(): Promise<BuyerPersona[]> {
    const names = (await readdir(dir).catch(() => [] as string[])).filter((name) => name.endsWith(EXTENSION)).sort();
    const read = await Promise.all(names.map(async (name) => parsePersona(name.slice(0, -EXTENSION.length), await readFile(join(dir, name), 'utf8').catch(() => ''))));

    return read.flatMap((one) => one ?? []);
  }

  return {
    list,
    async save(persona: BuyerPersona): Promise<BuyerPersona> {
      const slug = persona.slug !== '' && SLUG.test(persona.slug) ? persona.slug : slugOf(persona.name);
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, `${slug}${EXTENSION}`), serializePersona({ ...persona, slug }));

      return { ...persona, slug };
    },
    async remove(slug: string): Promise<void> {
      if (!SLUG.test(slug)) {
        throw new Error(`Not a persona: ${slug}`);
      }
      await rm(join(dir, `${slug}${EXTENSION}`), { force: true });
    },
    watch(changed: (list: BuyerPersona[]) => void) {
      return watchFeega(inPersonas)(root, () => void list().then(changed));
    }
  };
}
