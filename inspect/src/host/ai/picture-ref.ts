import { createHash } from 'node:crypto';
import type { ImageRef, Picture } from './agent-session';

const BASE64 = 'base64';

export const pictureRef = ({ mimeType, data }: Picture): ImageRef => ({ hash: createHash('sha256').update(Buffer.from(data, BASE64)).digest('hex'), mimeType });
