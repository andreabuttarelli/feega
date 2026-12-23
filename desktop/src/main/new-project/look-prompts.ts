import { CLEAN_SLOT, type Look, type LookRequest } from '../../../../packages/home-ui/src/new-project/model';
import { ALLOWED_FONTS } from './look-fonts';

const CONTRACT = `Reply with one JSON object and nothing else. Do not use tools. Keys:
name (1 to 3 words), mood (a short phrase), brand (the name of the thing, from the request),
palette {page, surface, ink, muted, accent, onAccent, line, spot} (each #rrggbb, ink readable on page, onAccent readable on accent),
display and body (font names from: ${ALLOWED_FONTS.join(', ')}),
displayWeight (integer 300 to 900), displayTracking (em value such as -0.04em), displayCase ("none" or "uppercase"),
radius (integer pixels, 0 to 28),
headline, lede, button, section (short real copy for this request, no placeholder text),
nav (2 to 4 labels), items (exactly 3 of {title, line}),
layout (one of: poster, glow, board).`;

const CLEAN_BRIEF = `Brief: Clean. Neutral ground, one sans for display and body, 1px lines, radius 8 to 10, a near-black button with white text, one restrained accent in "spot". Quiet and precise, in the spirit of shadcn. Set layout to "poster"; it is replaced.`;

const DIRECTIONS = ['Direction one: expressive and editorial, a serif or display face with strong contrast, warm or deep colour ground.', 'Direction two: bold and modern, a heavy or geometric face, saturated accent, generous radius or none at all.'];

const FREE_BRIEF = (slot: number, round: number) => `Brief: Free. ${DIRECTIONS[(slot - CLEAN_SLOT - 1 + round) % DIRECTIONS.length]} It must not look like a plain white page with one sans.`;

const briefOf = (slot: number, round: number) => (slot === CLEAN_SLOT ? CLEAN_BRIEF : FREE_BRIEF(slot, round));

export const makePrompt = (request: LookRequest, slot: number, round: number) =>
  `You design one visual look for a new ${request.kind} project. The request: "${request.text}".\n\n${briefOf(slot, round)}\n\n${CONTRACT}`;

export const changePrompt = (look: Look, words: string) =>
  `You change one visual look. Current look as JSON: ${JSON.stringify(look)}.\nThe person asks: "${words}".\nKeep everything that the request does not touch.\n\n${CONTRACT}`;
