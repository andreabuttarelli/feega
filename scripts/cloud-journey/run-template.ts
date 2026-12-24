const DEFAULT_TEMPLATE_LETTER = 'g';

export const runTemplateLetter = (): string => process.env.JOURNEY_TEMPLATE ?? DEFAULT_TEMPLATE_LETTER;
