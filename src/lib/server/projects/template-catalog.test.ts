import { describe, expect, it } from 'vitest';
import { Stack } from '../../../../cli/lib/scaffold/stacks';
import { Template, TEMPLATES } from '../../../../cli/lib/scaffold/templates';
import { projectFiles } from '../../../../cli/lib/scaffold/project-files';
import { templateCatalog } from './template-catalog';

describe('templateCatalog', () => {
  it('holds every library section a template names, free tier', async () => {
    const catalog = await templateCatalog();
    const wanted = Object.values(TEMPLATES).flat();

    for (const id of wanted) {
      expect(catalog.items.find((item) => item.id === id)?.tier).toBe('free');
    }
  });

  for (const stack of Object.values(Stack)) {
    for (const template of Object.values(Template)) {
      it(`composes ${template} on ${stack}`, async () => {
        const out = await projectFiles({ stack, template, name: 'Shop Front', catalog: await templateCatalog() });

        expect(out.ok).toBe(true);
      });
    }
  }
});
