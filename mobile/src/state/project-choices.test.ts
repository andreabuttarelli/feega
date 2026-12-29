import { describe, expect, it } from 'vitest';
import { Home, type ProjectRow } from '../projects';
import { projectChoices } from './project-choices';

const project = (name: string, usedAt: number, where = Home.Computer): ProjectRow => ({ id: name, name, framework: null, activity: '1m', usedAt, by: null, where, live: false });

describe('the project of a new chat', () => {
  it('offers the last used one first, each once', () => {
    const chats = [{ project: 'blog', updatedAt: 9 }, { project: 'shop', updatedAt: 2 }];

    expect(projectChoices({ chats, projects: [project('shop', 4), project('docs', 1), project('far', 99, Home.Cloud)], cloud: false })).toEqual(['blog', 'shop', 'docs']);
  });
});
