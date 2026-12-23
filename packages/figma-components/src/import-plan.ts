import { emitReact } from './emit-react';
import { emitSvelte } from './emit-svelte';
import type { ComponentRef, EmittedFile, Resolve } from './emit-shared';
import type { Styling } from './emit-style';
import type { FigmaFile, VariableNames } from './figma-file';
import type { Links } from './links';
import { matchComponents, Proposal, type Match } from './match';
import { planOf } from './plan';
import { readFigmaFile } from './read';
import type { ProjectToken } from './tokens';

export enum Framework {
  React = 'react',
  Svelte = 'svelte'
}

export type ImportRequest = {
  file: FigmaFile;
  variables?: VariableNames;
  tokens: ProjectToken[];
  existing: ComponentRef[];
  links: Links;
  framework: Framework;
  styling: Styling;
  directory: string;
  decisions?: Record<string, Proposal>;
};

export type ImportPlan = { matches: Match[]; files: EmittedFile[]; links: Links; warnings: string[] };

const generatedRef = (name: string, framework: Framework): ComponentRef =>
  framework === Framework.React ? { name, path: `./${name}`, named: true } : { name, path: `./${name}.svelte`, named: false };

export function planImport(request: ImportRequest): ImportPlan {
  const { file, framework, styling, tokens, directory } = request;
  const design = readFigmaFile(file, request.variables);
  const proposed = matchComponents(design.components, request.existing, request.links);
  const matches = proposed.map((match): Match => {
    const action = request.decisions?.[match.component.id] ?? match.action;

    return action === Proposal.Link && match.target ? { ...match, action } : { component: match.component, action: Proposal.Add };
  });
  const plans = matches.map((match) => ({ match, plan: planOf(match.component, tokens) }));
  const refs = new Map<string, ComponentRef>(plans.map(({ match, plan }) => [match.component.id, match.action === Proposal.Link && match.target ? match.target : generatedRef(plan.name, framework)]));
  const resolve: Resolve = (id) => refs.get(id);
  const emit = framework === Framework.React ? emitReact : emitSvelte;
  const files = plans.filter(({ match }) => match.action === Proposal.Add).flatMap(({ plan }) => emit(plan, resolve, styling).files.map((emitted) => ({ ...emitted, path: `${directory}/${emitted.path}` })));
  const links = { ...request.links };
  for (const { component, target } of matches.filter((match) => match.action === Proposal.Link && match.target)) {
    links[component.id] = target!;
  }

  return { matches, files, links, warnings: design.warnings };
}
