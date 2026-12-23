import type { OutgoingHttpHeaders } from 'node:http';

export const CLEAR_SITE_DATA = 'clear-site-data';
export const STORAGE_DIRECTIVE = '"storage"';

export enum Visitor {
  Editor = 'editor',
  Guest = 'guest'
}

export enum Request {
  Page = 'page',
  Other = 'other'
}

export function freshStorage() {
  let spent = false;

  return (visitor: Visitor, request: Request): OutgoingHttpHeaders => {
    if (spent || visitor === Visitor.Guest || request === Request.Other) {
      return {};
    }
    spent = true;

    return { [CLEAR_SITE_DATA]: STORAGE_DIRECTIVE };
  };
}
