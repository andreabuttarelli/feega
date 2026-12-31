import { describe, expect, it } from 'vitest';
import { Home, type ProjectRow } from '../projects';
import { canAnswer } from './start-project';

const project = (name: string, usedAt: number, where = Home.Computer): ProjectRow => ({ id: name, name, framework: null, activity: '1m', usedAt, by: null, where, live: false });

describe('whether a project can answer now', () => {
  it('is yes for Cloud and no for a computer that is off', () => {
    const input = {
      chats: [{ id: 'mac|1', project: 'local', updatedAt: 10 }],
      projects: [project('local', 10), project('cloud-app', 5, Home.Cloud)],
      linked: [{ id: 'mac', online: false }],
      cloud: true
    };

    expect(canAnswer('local', input)).toBe(false);
    expect(canAnswer('cloud-app', input)).toBe(true);
  });

  it('is yes for a project whose computer is online', () => {
    const input = {
      chats: [{ id: 'mac|1', project: 'local', updatedAt: 10 }],
      projects: [project('local', 10), project('cloud-app', 5, Home.Cloud)],
      linked: [{ id: 'mac', online: true }],
      cloud: true
    };

    expect(canAnswer('local', input)).toBe(true);
  });
});
