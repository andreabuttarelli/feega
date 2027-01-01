import { AgentChoiceState, agentChoices, type CloudAccount } from '../state/cloud-agent';
import { Sheet, TitleCase } from './Sheet';
import { SheetGroup, SheetRow } from './SheetRow';

const CHOICE_NOTE: Record<AgentChoiceState, string> = {
  [AgentChoiceState.Included]: 'Included in your plan',
  [AgentChoiceState.Connected]: 'Your own account',
  [AgentChoiceState.NotConnected]: 'Connect your account'
};

type Props = {
  accounts: CloudAccount[];
  selected: string;
  onPick: (agent: string) => void;
  onConnect: (agent: string) => void;
  onClose: () => void;
};

export function CloudAgentSheet({ accounts, selected, onPick, onConnect, onClose }: Props) {
  const choices = agentChoices({ accounts, chosen: selected });

  return (
    <Sheet title="Who answers" titleCase={TitleCase.Kept} onClose={onClose}>
      <SheetGroup>
        {choices.map((choice) => {
          const connect = choice.state === AgentChoiceState.NotConnected;

          return (
            <SheetRow
              key={choice.agent}
              title={choice.label}
              note={CHOICE_NOTE[choice.state]}
              selected={!connect && selected === choice.agent}
              chevron={connect}
              onPress={() => (connect ? onConnect(choice.agent) : onPick(choice.agent))}
            />
          );
        })}
      </SheetGroup>
    </Sheet>
  );
}
