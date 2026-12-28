import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useApp } from '../app-state';
import { onAskFocus, takeFocus } from '../state/ask-focus';
import { consentNeeded } from '../state/ai-consent';
import { attachOf, withChip, withoutChip, type Context } from '../state/context';
import { rememberFirst } from '../state/first-message';
import { Start, startOf } from '../state/home-start';
import { choicesOf, suggested, type Choice } from '../state/new-chat';
import { photoRows } from '../state/photos';
import { useTransport } from '../transport/context';
import { color, face, font, space } from '../theme';
import { AiConsentSheet } from './AiConsentSheet';
import { Composer, Delivery, Inset } from './Composer';
import { ContextChips } from './ContextChips';
import { NewChatSheet } from './NewChatSheet';
import { PlusSheet } from './PlusSheet';
import { WhereSheet } from './WhereSheet';
import { useRoster, useThreads } from './use-crew';
import { useAiConsent } from './use-ai-consent';
import { FeegoMenu, useFeegoDot } from './FeegoMenu';

const SHEET_SETTLE_MS = 450;
const WAIT_NOTE = 'Still looking for your agents. Try again in a moment.';

export function HomeAsk({ trailing }: { trailing?: ReactNode }) {
  const transport = useTransport();
  const { connected, linked } = useApp();
  const { roster, ready } = useRoster();
  const threads = useThreads();
  const consent = useAiConsent();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState('');
  const [chips, setChips] = useState<Context[]>([]);
  const [plus, setPlus] = useState(false);
  const [menu, setMenu] = useState(false);
  const [picking, setPicking] = useState(false);
  const [chosen, setChosen] = useState<Choice | null>(null);
  const dot = useFeegoDot(null);
  const [where, setWhere] = useState(false);
  const [consenting, setConsenting] = useState<string | null>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    const focus = () => (takeFocus(), input.current?.focus());
    takeFocus() && input.current?.focus();

    return onAskFocus(focus);
  }, []);

  const choice = chosen ?? suggested(choicesOf(roster.team, roster.providers, ''), threads);

  const deliver = (message: string) => {
    const attach = attachOf(chips);
    setProblem('');
    transport.start(message, choice?.target, attach).then(
      (created) => (rememberFirst(created, message), setText(''), setChips([]), router.push(`/thread/${created}`)),
      (error) => setProblem(String(error.message ?? error))
    );
  };

  const send = (message: string) => {
    setText(message);
    pick(message);

    return Delivery.Kept;
  };

  const pick = (message: string) => {
    const start = startOf({ connected, online: linked.some((link) => link.online), ready, agent: choice !== null });

    if (start === Start.Ask) {
      setWhere(true);

      return;
    }

    if (start === Start.Wait) {
      setProblem(WAIT_NOTE);

      return;
    }

    if (consentNeeded({ provider: choice?.target.provider ?? '', granted: consent.granted })) {
      setConsenting(message);

      return;
    }

    deliver(message);
  };

  const allow = () => {
    const message = consenting;
    consent.allow(choice?.target.provider ?? '');
    setConsenting(null);
    message !== null && deliver(message);
  };

  return (
    <View>
      {problem ? <Text style={styles.problem}>{problem}</Text> : null}
      <Composer
        value={text}
        onChange={setText}
        inputRef={input}
        inset={Inset.None}
        placeholder="ask Feego"
        above={<ContextChips chips={chips} onRemove={(chip) => setChips((current) => withoutChip(current, chip))} />}
        onSend={send}
        onFace={() => setMenu(true)}
        dot={dot}
        trailing={trailing}
      />
      {menu && <FeegoMenu thread={null} info={null} target={choice} setup={null} onAdd={() => setTimeout(() => setPlus(true), SHEET_SETTLE_MS)} onPickAgent={() => setTimeout(() => setPicking(true), SHEET_SETTLE_MS)} onSwitchAgent={() => undefined} onClose={() => setMenu(false)} />}
      {picking && <NewChatSheet selected={chosen?.id ?? null} onPick={(next) => (setChosen(next), setPicking(false))} onManage={() => setPicking(false)} onClose={() => setPicking(false)} />}
      {plus && <PlusSheet chips={chips} photoRows={photoRows(null)} onPick={(chip) => setChips((current) => withChip(current, chip))} onPhotos={() => undefined} onClose={() => setPlus(false)} onOpenChat={(chat) => router.push(`/thread/${chat}`)} />}
      {where && <WhereSheet onClose={() => setWhere(false)} />}
      {consenting !== null && <AiConsentSheet provider={choice?.target.provider ?? ''} onAllow={allow} onDecline={() => setConsenting(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  problem: { color: color.statusInk, fontFamily: face.body, fontSize: font.label, paddingHorizontal: space.gutter, paddingTop: space.s2 }
});
