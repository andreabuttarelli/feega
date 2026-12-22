import { describe, expect, it } from 'vitest';
import { passes } from './filter';

const issue = { action: 'create', type: 'Issue', data: { title: 'Fix the footer', priority: 2, labels: [{ name: 'design' }, { name: 'bug' }], team: { key: 'WEB' } } };

describe('event filter', () => {
  it('lets everything through when there is no filter', () => {
    expect(passes(issue, {})).toBe(true);
  });

  it('matches a value at a path, ignoring case', () => {
    expect(passes(issue, { 'data.team.key': 'web' })).toBe(true);
    expect(passes(issue, { 'data.team.key': 'api' })).toBe(false);
  });

  it('matches a list that contains the value, by name for objects', () => {
    expect(passes(issue, { 'data.labels': 'design' })).toBe(true);
    expect(passes(issue, { 'data.labels': 'sales' })).toBe(false);
  });

  it('matches any of several wanted values', () => {
    expect(passes(issue, { 'data.labels': ['sales', 'bug'] })).toBe(true);
  });

  it('matches numbers and needs every key to match', () => {
    expect(passes(issue, { 'data.priority': 2, 'data.labels': 'design' })).toBe(true);
    expect(passes(issue, { 'data.priority': 2, 'data.labels': 'sales' })).toBe(false);
  });

  it('does not match a path that is missing', () => {
    expect(passes(issue, { 'data.assignee': 'ada' })).toBe(false);
    expect(passes(null, { 'data.assignee': 'ada' })).toBe(false);
  });
});
