import { CLEAN_SLOT, LookKind, type Look } from './model';

const fingerprint = (look: Look) => `${look.palette.page}|${look.palette.accent}|${look.display}|${look.layout}`;

export const slotKindOf = (slot: number) => (slot === CLEAN_SLOT ? LookKind.Clean : LookKind.Free);

export const fitsSlot = (slot: number, look: Look) => look.kind === slotKindOf(slot);

const composed = (look: Look) => `${look.composition}|${look.palette.page}`;

const unique = (looks: Look[], key: (look: Look) => string) => new Set(looks.map(key)).size === looks.length;

export const differ = (looks: Look[]) => unique(looks, fingerprint) && unique(looks, composed);

export const validSlots = (looks: Look[]) => looks.every((look, slot) => fitsSlot(slot, look)) && differ(looks);
