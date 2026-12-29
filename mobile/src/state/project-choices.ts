import { Home, type ProjectRow } from '../projects';

type Input = { chats: { project: string; updatedAt: number }[]; projects: ProjectRow[]; cloud: boolean };

export function projectChoices({ chats, projects, cloud }: Input): string[] {
  const reachable = projects.filter((project) => cloud || project.where === Home.Computer);
  const used = [...chats.map((chat) => ({ name: chat.project, at: chat.updatedAt })), ...reachable.map((project) => ({ name: project.name, at: project.usedAt }))];

  return [...new Set(used.sort((a, b) => b.at - a.at).map((one) => one.name).filter(Boolean))];
}
