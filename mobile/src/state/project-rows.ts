import { Home, type ProjectRow } from '../projects';
import type { HomeRow } from './home-chats';
import { ChatStatus } from './status';

const START_LINE = 'Start here';

type Input = { projects: ProjectRow[]; chats: { project: string }[]; held: Record<string, { text: string; at: number }>; cloud: boolean };

const rowOf = (project: string, line: string, updatedAt: number): HomeRow => ({
  thread: { id: `project:${project}`, project, title: project, agent: '', last: line, updatedAt, running: false },
  status: ChatStatus.Idle,
  line,
  unstarted: true
});

export function unstartedRows({ projects, chats, held, cloud }: Input): HomeRow[] {
  const started = new Set(chats.map((chat) => chat.project));
  const reachable = projects.filter((project) => cloud || project.where === Home.Computer);
  const quiet = reachable.filter((project) => !started.has(project.name) && !held[project.name]);
  const waiting = Object.entries(held).map(([name, message]) => rowOf(name, message.text, message.at));

  return [...waiting, ...quiet.map((project) => rowOf(project.name, START_LINE, project.usedAt))];
}

export function matching(rows: HomeRow[], project: string | null, query: string): HomeRow[] {
  const words = query.trim().toLowerCase();

  return rows.filter((row) => (project === null || row.thread.project === project) && row.thread.project.toLowerCase().includes(words));
}

export function withUnstarted(chats: HomeRow[], unstarted: HomeRow[]): HomeRow[] {
  const urgent = chats.filter((row) => row.status === ChatStatus.NeedsYou);
  const rest = chats.filter((row) => row.status !== ChatStatus.NeedsYou);

  return [...urgent, ...[...rest, ...unstarted].sort((a, b) => b.thread.updatedAt - a.thread.updatedAt)];
}
