import type { PhoneApp } from '../cloud/apps';
import { Sheet, SheetSize } from './Sheet';
import { SheetRow } from './SheetRow';

const ROOT_FOLDER = '.';

const folderLine = (one: PhoneApp, last: boolean): string => [one.app === ROOT_FOLDER ? 'main folder' : `folder ${one.app}`, one.framework, ...(last ? ['opened last'] : [])].join(' · ');

type Props = { apps: PhoneApp[]; last: string | null; onPick: (app: string) => void; onClose: () => void };

export function AppSheet({ apps, last, onPick, onClose }: Props) {
  return (
    <Sheet title="which app do you want to open?" size={SheetSize.Tall} onClose={onClose}>
      {apps.map((one) => (
        <SheetRow key={one.app} title={one.name} note={folderLine(one, one.app === last)} selected={one.app === last} chevron onPress={() => onPick(one.app)} />
      ))}
    </Sheet>
  );
}
