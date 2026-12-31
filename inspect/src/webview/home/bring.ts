import type { Attached } from '../../attachments';
import type { AcpId } from '../../host/ai/acp-agents';
import type { Picture } from '../../host/ai/agent-session';
import type { Template } from '../../../../cli/lib/scaffold/templates';
import type { Framework } from '../../../../packages/home-ui/src/new-project/model';

export enum Taken {
  Open = 'open',
  Refuse = 'refuse'
}

export enum BringKind {
  Clone = 'clone',
  Template = 'template',
  Fresh = 'fresh',
  Local = 'local',
  Design = 'design'
}

export type AskedBring = BringKind.Clone | BringKind.Template;

export type FirstMessage = { agent: AcpId; text: string; images: Picture[]; files: Attached[] };

export type BringAsk = { kind: BringKind.Clone; url: string; parent: string; first?: FirstMessage | null; taken?: Taken } | { kind: BringKind.Fresh; parent: string; first: FirstMessage } | { kind: BringKind.Local; dir: string; first: FirstMessage | null } | { kind: BringKind.Template; template: Template; framework: Framework; name: string; parent: string } | { kind: BringKind.Design; name: string; parent: string };

export type Brought = { ok: true; dir: string } | { ok: false; reason: string };
