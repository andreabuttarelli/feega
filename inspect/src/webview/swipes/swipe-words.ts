const KEEP = /\b(feega|feego)\b/gi;

export const lowerTitle = (title: string): string => title.toLowerCase().replace(KEEP, (name) => name[0].toUpperCase() + name.slice(1));
