import { describe, expect, it } from 'vitest';
import { ProjectKind, ProjectStatus, inRail, type MenuProject } from './project-menu';

const project = (name: string, kind: ProjectKind, status = ProjectStatus.Ready): MenuProject => ({ key: name, kind, name, status, working: false, waiting: 0, current: false, at: 0, icon: null });

describe('projects in the rail', () => {
  it('shows an open project when it is the only one, from the moment it starts', () => {
    expect(inRail([project('leads', ProjectKind.Open, ProjectStatus.Starting), project('old', ProjectKind.Recent)]).map((one) => one.name)).toEqual(['leads']);
  });

  it('shows none when nothing is open', () => {
    expect(inRail([project('old', ProjectKind.Recent)])).toEqual([]);
  });
});
