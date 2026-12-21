export type LinkState = { host?: string; project?: string; chat?: string; proposals?: string[]; approvals?: string[]; running?: string[] };

export type Link = { orgId: string; userId: string; telegramUserId: number; chatId: number; state: LinkState };

export interface Links {
  find(telegramUserId: number): Promise<Link | null>;
  save(link: Link): Promise<void>;
  patch(telegramUserId: number, state: LinkState): Promise<void>;
  remove(telegramUserId: number): Promise<void>;
  all(): Promise<Link[]>;
}
