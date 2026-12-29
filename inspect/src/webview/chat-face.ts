import { identityOf, type FeegoLook, type NamedChat } from '../../../packages/faces/src';

export { identityOf, nameOf } from '../../../packages/faces/src';

export const faceOfChat = (chats: NamedChat[], id: string, project: FeegoLook): FeegoLook => identityOf(chats, id, project)?.face ?? project;
