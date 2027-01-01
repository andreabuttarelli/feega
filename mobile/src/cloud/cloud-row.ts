import { Home, type ProjectRow } from '../projects';
import { projectOfChat } from './chat-id';
import { keptUuidOf } from './kept-chats';
import type { Space } from './personal';

export enum KeptCloud {
  Project = 'project',
  Space = 'space',
  Wait = 'wait'
}

export function keptCloudOf(chat: string | null, project: ProjectRow | undefined, space: Space | null): KeptCloud | null {
  if (chat === null || keptUuidOf(chat) === null) {
    return null;
  }

  if (project) {
    return KeptCloud.Project;
  }

  if (space) {
    return KeptCloud.Space;
  }

  return KeptCloud.Wait;
}

export function cloudRowOf(projects: ProjectRow[], home: string | undefined, chat: string | null): ProjectRow | undefined {
  const cloud = projects.filter((row) => row.where === Home.Cloud);
  if (chat !== null) {
    const chatProject = projectOfChat(chat);
    const byId = chatProject === null ? undefined : cloud.find((row) => row.id === chatProject);
    if (byId) {
      return byId;
    }
  }

  return cloud.find((row) => row.name === home);
}
