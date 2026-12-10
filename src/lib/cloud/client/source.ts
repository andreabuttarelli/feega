import { draftOfInput, type Draft } from '$lib/projects/draft';
import { repoOf } from './picker';

export type Source = { repo: string; ref: string; trail: string; draft: Draft | null };

export function sourceOf(input: string): Source {
  const draft = draftOfInput(input);
  if (draft) {
    return { repo: '', ref: '', trail: `draft:${draft.name}`, draft };
  }

  const { repo, ref } = repoOf(input);

  return { repo, ref, trail: repo, draft: null };
}
