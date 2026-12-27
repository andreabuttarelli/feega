import { AppPresence, showsPages } from '../app-presence';
import { ServerAction, ToHost } from '../messages';
import { BoardTool } from './board-bar';
import { SideTab } from './chat-layout';
import { SwitchMode } from './editor-mode';
import { toHost } from './host';
import { Piece } from './shell-plan';

export const app = $state({ presence: AppPresence.Down, heard: false, line: null as string | null, answers: 0 });

const NEEDS_APP: ReadonlySet<string> = new Set([SideTab.Page, SideTab.Map, SideTab.Data, SideTab.Studio]);
const MODES_NEED_APP: ReadonlySet<SwitchMode> = new Set([SwitchMode.Design, SwitchMode.Flows, SwitchMode.Data, SwitchMode.Cms]);
const TOOLS_NEED_APP: ReadonlySet<BoardTool> = new Set([BoardTool.View, BoardTool.Component]);
const PIECES_NEED_APP: ReadonlySet<Piece> = new Set([Piece.Share, Piece.Publish]);

export const pagesShown = (): boolean => showsPages(app.presence);
export const kindShown = (kind: SideTab): boolean => pagesShown() || !NEEDS_APP.has(kind);
export const modeShown = (mode: SwitchMode): boolean => pagesShown() || !MODES_NEED_APP.has(mode);
export const toolShown = (tool: BoardTool): boolean => pagesShown() || !TOOLS_NEED_APP.has(tool);
export const pieceShown = (piece: Piece): boolean => pagesShown() || !PIECES_NEED_APP.has(piece);

export const NO_PAGES = 'this folder has no app yet, so it has no pages, flows or data to show. use a board';
export const APP_READY = 'my app is ready';

export const lookAgain = () => toHost({ kind: ToHost.Server, action: ServerAction.LookAgain });

export function presenceHeard(presence: AppPresence, line: string | null) {
  app.presence = presence;
  app.line = line;
  app.heard = true;
  app.answers += 1;
}
