import type { DesignsAnswer } from '../messages';
import type { FigmaApi } from './figma-import';

type Deps = { api: () => FigmaApi | undefined; post: (answer: DesignsAnswer) => Promise<void> };

const UNAVAILABLE = 'unavailable';

export function designsHost({ api, post }: Deps) {
  async function answer(read: (api: FigmaApi) => Promise<DesignsAnswer>) {
    const one = api();
    if (!one) {
      return post({ error: UNAVAILABLE });
    }
    try {
      await post(await read(one));
    } catch {
      await post({ error: UNAVAILABLE });
    }
  }

  return {
    files: (project: string) => answer(async (one) => ({ files: (await one.files?.(project))?.files ?? [] })),
    file: (file: string) => answer(async (one) => ({ detail: await one.file?.(file) })),
    pictures: (file: string, ids: string[]) => answer(async (one) => ({ file, pictures: (await one.pictures?.(file, ids))?.pictures ?? {} }))
  };
}
