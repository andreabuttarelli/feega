import { router } from 'expo-router';
import { Blocks, Camera, ClipboardPaste, Download, FileText, Images, LayoutGrid, PanelTop, Search } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { openedPage } from '../state/open-page';
import { Source, type PhotoRows } from '../state/photos';
import { Chip, itemsNote, nameOfItem, routeOf, type Context } from '../state/context';
import { useTransport } from '../transport/context';
import type { BoardItemRef, BoardRef } from '../transport/types';
import { color, face, font, radius, space } from '../theme';
import { ImportSheet } from './ImportSheet';
import { ListStates } from './ListStates';
import { Sheet, SheetSize } from './Sheet';
import { SheetGroup, SheetRow } from './SheetRow';
import { useLoad } from './use-load';

enum Screen {
  Root = 'root',
  Files = 'files',
  Boards = 'boards',
  Board = 'board',
  Import = 'import'
}

type Props = { chips: Context[]; photoRows: PhotoRows; onPick: (chip: Context) => void; onPhotos: (source: Source) => void; onClose: () => void; onOpenChat: (chat: string) => void };

export type AddProps = Omit<Props, 'onClose'>;

const ICON = 18;

function Files({ chips, onPick }: Pick<Props, 'chips' | 'onPick'>) {
  const transport = useTransport();
  const [query, setQuery] = useState('');
  const found = useLoad(() => transport.files(query), [] as string[], [transport, query]);
  const chosen = new Set(chips.flatMap((chip) => (chip.kind === Chip.File ? [chip.path] : [])));

  return (
    <>
      <View style={styles.search}>
        <Search size={16} color={color.text3} />
        <TextInput style={styles.field} value={query} onChangeText={setQuery} placeholder="Search files" placeholderTextColor={color.text3} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Search files" />
      </View>
      <ListStates state={found.state} error={found.error} empty={found.data.length === 0} emptyText="No files match." onRetry={found.reload} />
      {found.data.length > 0 && (
        <SheetGroup>
          {found.data.map((path) => (
            <SheetRow key={path} lead={<FileText size={ICON} color={color.text2} />} title={path.split('/').at(-1) ?? path} note={path} selected={chosen.has(path)} onPress={() => onPick({ kind: Chip.File, path })} />
          ))}
        </SheetGroup>
      )}
    </>
  );
}

function Boards({ onOpen }: { onOpen: (board: BoardRef) => void }) {
  const transport = useTransport();
  const boards = useLoad(() => transport.boards(), [] as BoardRef[], [transport]);

  return (
    <>
      <ListStates state={boards.state} error={boards.error} empty={boards.data.length === 0} emptyText="No boards in this project yet." onRetry={boards.reload} />
      {boards.data.length > 0 && (
        <SheetGroup>
          {boards.data.map((board) => (
            <SheetRow key={board.id} lead={<LayoutGrid size={ICON} color={color.text2} />} title={board.title} note={itemsNote(board.items.length)} chevron onPress={() => onOpen(board)} />
          ))}
        </SheetGroup>
      )}
    </>
  );
}

function Board({ board, onPick }: { board: BoardRef; onPick: (chip: Context) => void }) {
  const [items, setItems] = useState<BoardItemRef[]>([]);
  const toggle = (item: BoardItemRef) => setItems((now) => (now.includes(item) ? now.filter((one) => one !== item) : [...now, item]));

  return (
    <>
      <SheetGroup>
        <SheetRow title="The whole board" note={board.title} onPress={() => onPick({ kind: Chip.Board, board, items: [] })} />
      </SheetGroup>
      {board.items.length > 0 && <Text style={styles.cap}>Or pick items</Text>}
      <SheetGroup>
        {board.items.map((item) => (
          <SheetRow key={item.id} title={nameOfItem(item)} note={item.kind} selected={items.includes(item)} onPress={() => toggle(item)} />
        ))}
      </SheetGroup>
      {items.length > 0 && (
        <SheetGroup>
          <SheetRow title={items.length === 1 ? 'Add this item' : `Add ${items.length} items`} onPress={() => onPick({ kind: Chip.Board, board, items })} />
        </SheetGroup>
      )}
    </>
  );
}

export function PlusSheet({ chips, photoRows, onPick, onPhotos, onClose, onOpenChat, more }: Props & { more?: React.ReactNode }) {
  const [screen, setScreen] = useState(Screen.Root);
  const [board, setBoard] = useState<BoardRef | null>(null);
  const page = openedPage();
  const back = () => setScreen(screen === Screen.Board ? Screen.Boards : Screen.Root);

  if (screen === Screen.Import) {
    return <ImportSheet onClose={onClose} onBack={() => setScreen(Screen.Root)} onOpen={onOpenChat} />;
  }

  const pickAndClose = (chip: Context) => (onPick(chip), onClose());

  return (
    <Sheet title={screen === Screen.Root ? 'Add' : screen === Screen.Files ? 'Files from the project' : board && screen === Screen.Board ? board.title : 'Boards'} onClose={onClose} onBack={screen === Screen.Root ? undefined : back} size={SheetSize.Tall}>
      {screen === Screen.Root && (
        <>
          <SheetGroup>
            <SheetRow lead={<Images size={ICON} color={color.text2} />} title="Photo library" note={photoRows.hint ?? undefined} disabled={photoRows.disabled} onPress={() => onPhotos(Source.Library)} />
            <SheetRow lead={<Camera size={ICON} color={color.text2} />} title="Camera" disabled={photoRows.disabled} onPress={() => onPhotos(Source.Camera)} />
            <SheetRow lead={<ClipboardPaste size={ICON} color={color.text2} />} title="Paste" disabled={photoRows.disabled} onPress={() => onPhotos(Source.Clipboard)} />
          </SheetGroup>
          <SheetGroup>
            {page.url ? (
              <SheetRow
                lead={<PanelTop size={ICON} color={color.text2} />}
                title="This page"
                note={page.title || routeOf(page.url)}
                selected={chips.some((chip) => chip.kind === Chip.Page)}
                onPress={() => pickAndClose({ kind: Chip.Page, title: page.title, route: routeOf(page.url) })}
              />
            ) : null}
            <SheetRow lead={<FileText size={ICON} color={color.text2} />} title="Files from the project" chevron onPress={() => setScreen(Screen.Files)} />
            <SheetRow lead={<LayoutGrid size={ICON} color={color.text2} />} title="A board or board item" chevron onPress={() => setScreen(Screen.Boards)} />
          </SheetGroup>
          <SheetGroup>
            <SheetRow lead={<Download size={ICON} color={color.text2} />} title="Import conversation" chevron onPress={() => setScreen(Screen.Import)} />
          </SheetGroup>
          <SheetGroup>
            <SheetRow lead={<Blocks size={ICON} color={color.text2} />} title="Connect apps" chevron onPress={() => (onClose(), router.push('/apps'))} />
            {more}
          </SheetGroup>
        </>
      )}
      {screen === Screen.Files && <Files chips={chips} onPick={onPick} />}
      {screen === Screen.Boards && <Boards onOpen={(next) => (setBoard(next), setScreen(Screen.Board))} />}
      {screen === Screen.Board && board && <Board board={board} onPick={pickAndClose} />}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: space.s2, height: 44, paddingHorizontal: space.s3, borderRadius: radius.lg, backgroundColor: color.card },
  field: { flex: 1, height: 44, color: color.text, fontFamily: face.body, fontSize: font.body },
  cap: { color: color.text3, fontFamily: face.strong, fontSize: font.small, paddingTop: space.s2 }
});
