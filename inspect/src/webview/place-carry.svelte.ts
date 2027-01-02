import type { CarriedDraft } from './carried-draft';

export const placeCarry = $state<{ draft: CarriedDraft | null }>({ draft: null });
