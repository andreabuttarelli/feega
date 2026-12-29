const PREFIX = 'cloud-';
const SEPARATOR = '|';

export const projectLinkId = (projectId: string): string => `${PREFIX}${projectId}`;

export const projectChatId = (projectId: string, chat: string): string => `${projectLinkId(projectId)}${SEPARATOR}${chat}`;

export const ownChatOf = (id: string): string => id.slice(id.indexOf(SEPARATOR) + 1);
