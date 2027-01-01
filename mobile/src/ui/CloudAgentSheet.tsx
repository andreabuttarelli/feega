import { CLOUD_AGENT } from '../cloud/wake';
import type { CloudAccount } from '../state/cloud-agent';
import { Sheet, TitleCase } from './Sheet';
import { SheetGroup, SheetRow } from './SheetRow';

type Props = {
  accounts: CloudAccount[];
  selected: string;
  onPick: (agent: string) => void;
  onConnect: () => void;
  onClose: () => void;
};

export function CloudAgentSheet({ accounts, selected, onPick, onConnect, onClose }: Props) {
  return (
    <Sheet title="Who answers" titleCase={TitleCase.Kept} onClose={onClose}>
      <SheetGroup>
        <SheetRow
          title="Feega"
          note="Included in your plan"
          selected={selected === CLOUD_AGENT}
          onPress={() => onPick(CLOUD_AGENT)}
        />
        {accounts.map((account) => (
          <SheetRow
            key={account.agent}
            title={account.label}
            note="Your own account"
            selected={selected === account.agent}
            onPress={() => onPick(account.agent)}
          />
        ))}
        <SheetRow title="Connect another account" chevron onPress={onConnect} />
      </SheetGroup>
    </Sheet>
  );
}
