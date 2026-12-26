import type { Template } from '../../../../cli/lib/scaffold/templates';
import type { Framework } from '../../../../packages/home-ui/src/new-project/model';

export enum BringKind {
  Clone = 'clone',
  Template = 'template'
}

export type BringAsk = { kind: BringKind.Clone; url: string; parent: string } | { kind: BringKind.Template; template: Template; framework: Framework; name: string; parent: string };

export type Brought = { ok: true; dir: string } | { ok: false; reason: string };
