import type { ContentBlock } from '@agentclientprotocol/sdk';
import type { Picture } from './agent-session';

export type PromptBlock = ContentBlock;

export const promptBlocks = (text: string, images: Picture[], takesImages: boolean): PromptBlock[] => {
  const pictures = takesImages ? images.map(({ data, mimeType }) => ({ type: 'image' as const, data, mimeType })) : [];

  return [...pictures, { type: 'text', text }];
};
