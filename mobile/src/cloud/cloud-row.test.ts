import { describe, expect, it } from 'vitest';
import { Home, type ProjectRow } from '../projects';
import { NO_PROJECT } from '../transport/types';
import { projectChatId } from './chat-id';
import { KeptCloud, cloudRowOf, keptCloudOf } from './cloud-row';
import { keptChatId } from './kept-chats';

const project = (overrides: Partial<ProjectRow> = {}): ProjectRow => ({
  id: 'p1',
  name: 'shop',
  framework: null,
  activity: 'now',
  usedAt: 1,
  by: null,
  where: Home.Cloud,
  live: false,
  ...overrides
});

describe('finding the Cloud project row of a chat', () => {
  it('matches the chat project id before the project name', () => {
    const byId = project({ id: 'p2', name: 'other' });
    const byName = project({ id: 'p1', name: 'shop' });
    const row = cloudRowOf([byName, byId], 'shop', projectChatId('p2', 'c1'));

    expect(row).toBe(byId);
  });

  it('falls back to the project name when the chat is not linked to a project', () => {
    const row = project({ id: 'p1', name: 'shop' });

    expect(cloudRowOf([row], 'shop', 'local-chat')).toBe(row);
    expect(cloudRowOf([row], 'shop', null)).toBe(row);
  });

  it('ignores a computer project with the same name', () => {
    const computer = project({ where: Home.Computer });
    const cloud = project({ id: 'p2' });

    expect(cloudRowOf([computer, cloud], 'shop', projectChatId('p2', 'c1'))).toBe(cloud);
    expect(cloudRowOf([computer], 'shop', 'local-chat')).toBeUndefined();
  });
});

describe('routing a kept chat', () => {
  const keptId = keptChatId('p1', 'uuid-1');
  const space = { id: 's1', name: NO_PROJECT };

  it('goes to its Cloud project when that project is known', () => {
    const row = project({ id: 'p1' });

    expect(keptCloudOf(keptId, row, null)).toBe(KeptCloud.Project);
    expect(keptCloudOf(keptId, row, space)).toBe(KeptCloud.Project);
  });

  it('goes to the personal space when that space is known', () => {
    expect(keptCloudOf(keptId, undefined, space)).toBe(KeptCloud.Space);
  });

  it('waits instead of falling through to the computer when neither is known', () => {
    expect(keptCloudOf(keptId, undefined, null)).toBe(KeptCloud.Wait);
  });

  it('leaves chats that are not kept untouched', () => {
    expect(keptCloudOf(projectChatId('p1', 'c1'), undefined, null)).toBeNull();
    expect(keptCloudOf(null, undefined, null)).toBeNull();
  });
});
