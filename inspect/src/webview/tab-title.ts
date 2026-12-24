const PRODUCT = 'Feega';

export const tabTitle = (project: string): string => (project ? `${project} - ${PRODUCT}` : PRODUCT);
