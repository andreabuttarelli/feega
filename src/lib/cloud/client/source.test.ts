import { describe, expect, it } from 'vitest';
import { Stack } from '../../../../cli/lib/scaffold/stacks';
import { Template } from '../../../../cli/lib/scaffold/templates';
import { draftInputOf } from '$lib/projects/draft';
import { sourceOf } from './source';

describe('sourceOf', () => {
  it('reads a repo and a branch', () => {
    expect(sourceOf('ada/site@dev')).toEqual({ repo: 'ada/site', ref: 'dev', trail: 'ada/site', draft: null });
  });

  it('reads a project with no repo yet, keyed by its name', () => {
    const draft = { stack: Stack.Nuxt, template: Template.Blank, name: 'Shop' };

    expect(sourceOf(draftInputOf(draft))).toEqual({ repo: '', ref: '', trail: 'draft:Shop', draft });
  });
});
