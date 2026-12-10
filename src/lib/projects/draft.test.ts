import { describe, expect, it } from 'vitest';
import { draftInputOf, draftOfInput, draftOfParams } from './draft';
import { draftPathOf } from './paths';
import { Stack } from '../../../cli/lib/scaffold/stacks';
import { Template } from '../../../cli/lib/scaffold/templates';

const DRAFT = { stack: Stack.Next, template: Template.Landing, name: 'Shop Front' };

describe('draft', () => {
  it('survives the address', () => {
    const url = new URL(draftPathOf(DRAFT), 'https://oh.feega.app');

    expect(url.pathname).toBe('/app/p/new');
    expect(draftOfParams(url.searchParams)).toEqual(DRAFT);
  });

  it('survives the input handed to the VM', () => {
    expect(draftOfInput(draftInputOf(DRAFT))).toEqual(DRAFT);
    expect(draftOfInput('ada/site@main')).toBeNull();
  });

  it('refuses an unknown stack, an unknown template and an empty or long name', () => {
    expect(draftOfParams(new URLSearchParams({ ...DRAFT, stack: 'rails' }))).toBeNull();
    expect(draftOfParams(new URLSearchParams({ ...DRAFT, template: 'x' }))).toBeNull();
    expect(draftOfParams(new URLSearchParams({ ...DRAFT, name: '  ' }))).toBeNull();
    expect(draftOfParams(new URLSearchParams({ ...DRAFT, name: 'a'.repeat(61) }))).toBeNull();
  });
});
