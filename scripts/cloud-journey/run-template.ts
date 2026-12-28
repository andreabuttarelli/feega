import { imageOf, type Image } from './image';

const DEFAULT_TEMPLATE_LETTER = 'g';

export const runImage = (): Image => imageOf(process.env.JOURNEY_TEMPLATE ?? DEFAULT_TEMPLATE_LETTER, process.env.JOURNEY_HOST_PACKAGE);
