import { emitReact } from './emit-react';
import { emitSvelte } from './emit-svelte';
import { Framework, type ComponentRef, type EmittedFile, type PropLink, type Resolve } from './emit-shared';
import type { Styling } from './emit-style';
import type { FigmaFile, VariableNames } from './figma-file';
import type { ImageUrls } from './images';
import type { Links } from './links';
import { matchComponents, Proposal, type ExistingComponent, type Match } from './match';
import { figmaScreens, planPages, type PageRequest, type PageResult, type ScreenSource } from './page-plan';
import { planOf } from './plan';
import { readFigmaFile } from './read';
import type { ProjectToken } from './tokens';
import type { DesignFile } from './tree';

export { Framework };
export type ImportRequest = {
  file: FigmaFile;
  variables?: VariableNames;
  images?: ImageUrls;
  tokens: ProjectToken[];
  existing: ExistingComponent[];
  links: Links;
  framework: Framework;
  styling: Styling;
  directory: string;
  decisions?: Record<string, Proposal>;
  mappings?: Record<string, PropLink[]>;
  pages?: PageRequest;
};

export type DesignRequest = Omit<ImportRequest, 'file' | 'variables' | 'images'> & { design: DesignFile; screens?: ScreenSource[] };

export type ImportPlan = { matches: Match[]; files: EmittedFile[]; links: Links; warnings: string[]; pages: PageResult[]; refs: Record<string, ComponentRef> };

const generatedRef = (name: string, framework: Framework): ComponentRef =>
  framework === Framework.React ? { name, path: `./${name}`, named: true } : { name, path: `./${name}.svelte`, named: false };

const withoutProps = ({ name, path, named, mapping }: ExistingComponent): ComponentRef => ({ name, path, named, ...(mapping ? { mapping } : {}) });

export const planImport = (request: ImportRequest): ImportPlan => planDesign({ ...request, design: readFigmaFile(request.file, request.variables, request.images), screens: figmaScreens(request.file, request.variables ?? {}, request.images ?? {}) });

export function planDesign(request: DesignRequest): ImportPlan {
  const { design, framework, styling, tokens, directory } = request;
  const proposed = matchComponents(design.components, request.existing, request.links);
  const matches = proposed.map((match): Match => {
    const action = request.decisions?.[match.component.id] ?? match.action;

    if (action === Proposal.Skip) {
      return { component: match.component, action };
    }
    if (action !== Proposal.Link || !match.target) {
      return { component: match.component, action: Proposal.Add };
    }
    const mapping = request.mappings?.[match.component.id] ?? match.target.mapping;
    const target = withoutProps(match.target as ExistingComponent);

    return { ...match, action, target: mapping ? { ...target, mapping } : target };
  });
  const plans = matches.filter((match) => match.action !== Proposal.Skip).map((match) => ({ match, plan: planOf(match.component, tokens) }));
  const refs = new Map<string, ComponentRef>(plans.map(({ match, plan }) => [match.component.id, match.action === Proposal.Link && match.target ? match.target : generatedRef(plan.name, framework)]));
  const resolve: Resolve = (id) => refs.get(id);
  const emit = framework === Framework.React ? emitReact : emitSvelte;
  const emitted = plans.filter(({ match }) => match.action === Proposal.Add).map(({ plan }) => emit(plan, resolve, styling));
  const components = emitted.flatMap((result) => result.files.map((file) => ({ ...file, path: `${directory}/${file.path}` })));
  const pages = request.pages && request.screens ? planPages({ screens: request.screens, tokens, framework, componentDir: directory, styling, resolve, request: request.pages }) : [];
  const files = [...components, ...pages.flatMap((page) => page.files)];
  const notes = [...new Set(emitted.flatMap((result) => result.notes))];
  const links = { ...request.links };
  for (const { component, target } of matches.filter((match) => match.action === Proposal.Link && match.target)) {
    links[component.id] = target!;
  }

  return { matches, files, links, warnings: [...design.warnings, ...notes, ...pages.flatMap((page) => page.warnings)], pages, refs: Object.fromEntries(refs) };
}
