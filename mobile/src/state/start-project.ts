import { Home, type ProjectRow } from '../projects';
import type { Thread } from '../transport/types';
import { hostOfProject } from './tablet-home';

type Chat = Pick<Thread, 'id' | 'project' | 'updatedAt'>;
type Computer = { id: string; online: boolean };
export type StartInput = { chats: Chat[]; projects: ProjectRow[]; linked: Computer[]; cloud: boolean };

export function canAnswer(name: string, { chats, projects, linked, cloud }: StartInput): boolean {
  if (cloud && projects.some((project) => project.name === name && project.where === Home.Cloud)) {
    return true;
  }

  return hostOfProject(name, chats, linked) !== '';
}
