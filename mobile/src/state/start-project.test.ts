import { describe, expect, it } from 'vitest';
import { Home, type ProjectRow } from '../projects';
import { canAnswer, startProject } from './start-project';

const project = (name: string, usedAt: number, where = Home.Computer): ProjectRow => ({ id: name, name, framework: null, activity: '1m', usedAt, by: null, where, live: false });

describe('choosing the project of a new chat', () => {
  it('picks the Cloud project when the recent computer is off', () => {
    const input = {
      chats: [{ id: 'mac|1', project: 'local', updatedAt: 10 }],
      projects: [project('local', 10), project('cloud-app', 5, Home.Cloud)],
      linked: [{ id: 'mac', online: false }],
      cloud: true
    };

    expect(canAnswer('local', input)).toBe(false);
    expect(canAnswer('cloud-app', input)).toBe(true);
    expect(startProject(input)).toBe('cloud-app');
  });

  it('picks the most recent project when its computer is online', () => {
    const input = {
      chats: [{ id: 'mac|1', project: 'local', updatedAt: 10 }],
      projects: [project('local', 10), project('cloud-app', 5, Home.Cloud)],
      linked: [{ id: 'mac', online: true }],
      cloud: true
    };

    expect(canAnswer('local', input)).toBe(true);
    expect(startProject(input)).toBe('local');
  });

  it('falls back to the most recent project when everything is off', () => {
    const input = {
      chats: [{ id: 'mac|1', project: 'local', updatedAt: 10 }, { id: 'win|2', project: 'other', updatedAt: 4 }],
      projects: [project('local', 10), project('other', 4)],
      linked: [{ id: 'mac', online: false }, { id: 'win', online: false }],
      cloud: true
    };

    expect(startProject(input)).toBe('local');
  });

  it('returns undefined when there are no projects or chats', () => {
    expect(startProject({ chats: [], projects: [], linked: [], cloud: true })).toBeUndefined();
  });
});
