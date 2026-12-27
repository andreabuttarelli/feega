import { PresenceKind, type ProjectCard } from '$lib/projects/card';
import { projectPathOf } from '$lib/projects/paths';

export type WebProject = { id: string; name: string; at: string; sandbox: boolean; path: string | null };

export type WebState = { email: string | null; projects: WebProject[] };

export const webStateOf = (email: string | null, cards: ProjectCard[]): WebState => ({
  email,
  projects: cards.map((card) => ({ id: card.id, name: card.name, at: card.at, sandbox: card.presence.some((one) => one.kind === PresenceKind.Sandbox), path: card.repo ? projectPathOf(card.repo) : null }))
});
