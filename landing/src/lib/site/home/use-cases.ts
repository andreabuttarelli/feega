export enum UseCase {
  Design = 'design',
  Flows = 'flows',
  Personas = 'personas',
  Cms = 'cms'
}

export enum TabKey {
  Next = 'ArrowRight',
  Previous = 'ArrowLeft',
  First = 'Home',
  Last = 'End'
}

export type UseCaseShot = { id: UseCase; label: string; src: string; alt: string };

export const USE_CASES: readonly UseCaseShot[] = [
  { id: UseCase.Design, label: 'design your ui', src: '/site/hero/design.webp', alt: 'Feega with the chat on the left, an analytics dashboard with a heading selected, and the Layers and Properties panels open beside it' },
  { id: UseCase.Flows, label: 'user flows', src: '/site/hero/flows.webp', alt: 'The Feega infinite canvas with every page of a site and the paths between them' },
  { id: UseCase.Personas, label: 'ai personas', src: '/site/hero/personas.webp', alt: 'Persona cards for buyers like an agency owner and an indie hacker, with one persona open for editing' },
  { id: UseCase.Cms, label: 'cms', src: '/site/hero/cms.webp', alt: 'Feega content mode: a page listed on the left, its text fields in the middle and the live page on the right' }
];

const KEY_STEP: Partial<Record<string, number>> = { [TabKey.Next]: 1, [TabKey.Previous]: -1 };

export function tabAfterKey(current: number, key: string, count: number): number {
  if (key === TabKey.First) {
    return 0;
  }

  if (key === TabKey.Last) {
    return count - 1;
  }

  const step = KEY_STEP[key];
  if (step === undefined) {
    return current;
  }

  return (current + step + count) % count;
}
