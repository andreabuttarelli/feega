import type { Attached } from '../attachments';
import type { PreviewSpec } from '../agents/preview';
import type { Picture } from '../host/ai/agent-session';
import type { Pasted } from '../pasted-text';

export type CarriedDraft = {
  text: string;
  pictures: Picture[];
  files: Attached[];
  pasted: Pasted[];
  stills: PreviewSpec[];
};
