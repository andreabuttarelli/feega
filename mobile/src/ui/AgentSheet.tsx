import { CalendarClock, MessagesSquare, Smile } from 'lucide-react-native';
import { useState } from 'react';
import type { FeegoLook } from '../../../packages/faces/src';
import type { Speaker } from '../state/speaker';
import { color } from '../theme';
import { AvatarPicker } from './AvatarPicker';
import { RoutineDetail, RoutineList, useRoutines } from './RoutinesScreen';
import { Sheet, SheetSize, TitleCase } from './Sheet';
import { SheetNote, SheetRow } from './SheetRow';

enum Page {
  Root = 'root',
  Avatar = 'avatar',
  Routines = 'routines'
}

type Props = { thread: string; project: string; speaker: Speaker; onDress: ((look: FeegoLook) => void) | null; failure: string; onChats: () => void; onClose: () => void };

const ICON = 18;

export function AgentSheet({ thread, project, speaker, onDress, failure, onChats, onClose }: Props) {
  const [page, setPage] = useState(Page.Root);
  const [open, setOpen] = useState<string | null>(null);
  const routines = useRoutines(thread, project);
  const routine = routines.rows.find((row) => row.id === open);
  const titles: Record<Page, string> = { [Page.Root]: speaker.name, [Page.Avatar]: 'Avatar', [Page.Routines]: routine?.name ?? 'Routines' };
  const back = () => (routine ? setOpen(null) : setPage(Page.Root));

  return (
    <Sheet title={titles[page]} titleCase={page === Page.Root || routine ? TitleCase.Kept : TitleCase.Lower} size={page === Page.Root ? undefined : SheetSize.Tall} onBack={page === Page.Root ? undefined : back} onClose={onClose}>
      {page === Page.Root && (
        <>
          {onDress && <SheetRow lead={<Smile size={ICON} color={color.text2} />} title="Avatar" chevron onPress={() => setPage(Page.Avatar)} />}
          <SheetRow lead={<CalendarClock size={ICON} color={color.text2} />} title="Routines" chevron onPress={() => setPage(Page.Routines)} />
          <SheetRow lead={<MessagesSquare size={ICON} color={color.text2} />} title="Chats in this project" chevron onPress={onChats} />
        </>
      )}
      {page === Page.Avatar && onDress && (
        <>
          <AvatarPicker look={speaker.look} onChoose={onDress} />
          {failure ? <SheetNote text={failure} /> : null}
        </>
      )}
      {page === Page.Routines && !routine && <RoutineList routines={routines} onOpen={setOpen} onAsk={onClose} />}
      {page === Page.Routines && routine && <RoutineDetail routine={routine} failure={routines.failure} onSwitch={(enabled) => routines.enable(routine, enabled)} />}
    </Sheet>
  );
}
