import { Lang } from './titles';

const ITALIAN = /\b(il|la|le|gli|di|che|per|non|una|con|sono|come|più|della|questo|fai|metti|rendi|cambia|voglio)\b/gi;
const ENGLISH = /\b(the|and|to|of|is|that|for|with|this|make|change|please|want|it)\b/gi;

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

export const langOf = (text: string): Lang => (count(text, ITALIAN) > count(text, ENGLISH) ? Lang.It : Lang.En);
