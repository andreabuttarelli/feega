import type { Component } from 'svelte';
import { parseLink } from '../../../packages/boards/src/kinds';
import { ItemKind, type Item } from '../../../packages/boards/src/model';
import { setLink, writeContent } from './boards-state.svelte';
import { componentNameOf, frameNameOf } from './board-frame';
import BoardComponent from './BoardComponent.svelte';
import BoardDoc from './BoardDoc.svelte';
import BoardFrame from './BoardFrame.svelte';
import BoardImage from './BoardImage.svelte';
import BoardLink from './BoardLink.svelte';
import BoardText from './BoardText.svelte';
import BoardView from './BoardView.svelte';
import { viewName } from './board-view';

export type ViewProps = { item: Item; editing: boolean; onwrite: (content: string) => void; onleave: () => void };

type KindView = {
  view: Component<ViewProps>;
  tag: string;
  editable: boolean;
  save: (board: string, id: string, value: string) => void;
  name: (item: Item) => string;
};

const firstLine = (text: string, fallback: string): string => text.split('\n').find((line) => line.trim() !== '')?.replace(/^#+\s*/, '').trim().slice(0, 48) || fallback;

export const VIEWS: Record<ItemKind, KindView> = {
  [ItemKind.Text]: { view: BoardText, tag: 'p', editable: true, save: writeContent, name: (item) => firstLine(item.content, 'Text') },
  [ItemKind.Image]: { view: BoardImage, tag: 'img', editable: false, save: writeContent, name: (item) => item.source },
  [ItemKind.Link]: { view: BoardLink, tag: 'a', editable: true, save: (board, id, url) => void setLink(board, id, url), name: (item) => parseLink(item.content)?.title || parseLink(item.content)?.domain || 'Link' },
  [ItemKind.Frame]: { view: BoardFrame, tag: 'section', editable: false, save: writeContent, name: frameNameOf },
  [ItemKind.View]: { view: BoardView, tag: 'section', editable: false, save: writeContent, name: (item) => item.name || viewName(item) },
  [ItemKind.Component]: { view: BoardComponent, tag: 'component', editable: false, save: writeContent, name: componentNameOf },
  [ItemKind.Doc]: { view: BoardDoc, tag: 'article', editable: true, save: writeContent, name: (item) => firstLine(item.content, 'Doc') }
};
