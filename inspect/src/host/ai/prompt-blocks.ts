import type { Picture } from './agent-session';

export type PromptBlock = { type: 'image'; data: string; mimeType: string } | { type: 'text'; text: string };

export const promptBlocks = (text: string, images: Picture[], takesImages: boolean): PromptBlock[] => {
  const pictures = takesImages ? images.map(({ data, mimeType }) => ({ type: 'image' as const, data, mimeType })) : [];

  return [...pictures, { type: 'text', text }];
};
