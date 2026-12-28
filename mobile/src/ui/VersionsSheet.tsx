import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ageOf } from '../age';
import { agoLine } from '../state/home';
import { useTransport } from '../transport/context';
import type { Restored, Version, Versions } from '../transport/types';
import { color, space, type } from '../theme';
import { Button, ButtonLook } from './Button';
import { Sheet, SheetSize } from './Sheet';
import { SheetNote, SheetRow } from './SheetRow';
import { Load, useLoad } from './use-load';

const NONE: Versions = { possible: true, say: null, versions: [] };
const OFF = 'Versions are off on this computer.';
const EMPTY = 'No versions yet. Feega saves one before it changes your project.';

type Props = { thread: string; onClose: () => void };

export function VersionsSheet({ thread, onClose }: Props) {
  const transport = useTransport();
  const { state, data, error, reload } = useLoad(() => transport.versions(thread), NONE, [transport, thread]);
  const [asked, setAsked] = useState<Version | null>(null);
  const [restored, setRestored] = useState<Restored | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  const goBack = (ref: string) => {
    setBusy(true);
    setFailure('');
    transport.restore(thread, ref).then(
      (result) => (setRestored(result), setBusy(false)),
      (reason: Error) => (setFailure(reason.message), setBusy(false))
    );
  };

  const leave = () => (setAsked(null), setRestored(null), setFailure(''), reload());

  if (restored) {
    const { text, undo } = restored;

    return (
      <Sheet title="Version restored" onClose={onClose} onBack={busy ? undefined : leave} size={SheetSize.Short}>
        <View style={styles.block}>
          <Text style={type.body} accessibilityLiveRegion="polite">{text}</Text>
          {failure !== '' && <Text style={styles.failure} accessibilityRole="alert">{failure}</Text>}
          {undo && <Button label={busy ? 'Undoing…' : 'Undo'} look={ButtonLook.Secondary} disabled={busy} onPress={() => goBack(undo)} />}
          <Button label="Done" disabled={busy} onPress={onClose} />
        </View>
      </Sheet>
    );
  }

  if (asked) {
    return (
      <Sheet title="Go back to this version?" onClose={onClose} onBack={busy ? undefined : leave} size={SheetSize.Short}>
        <View style={styles.block}>
          <Text style={type.body}>{asked.title}. The files of your project on your computer go back to how they were then. You can undo this.</Text>
          {failure !== '' && <Text style={styles.failure} accessibilityRole="alert">{failure}</Text>}
          <Button label={busy ? 'Going back…' : 'Go back'} disabled={busy} onPress={() => goBack(asked.ref)} />
          <Button label="Cancel" look={ButtonLook.Secondary} disabled={busy} onPress={leave} />
        </View>
      </Sheet>
    );
  }

  return (
    <Sheet title="Versions" onClose={onClose} size={SheetSize.Tall}>
      {state === Load.Loading && <SheetNote text="Looking for versions" />}
      {state === Load.Failed && (
        <View style={styles.block}>
          <Text style={styles.failure} accessibilityRole="alert">{error}</Text>
          <Button label="Try again" look={ButtonLook.Secondary} onPress={reload} />
        </View>
      )}
      {state === Load.Ready && !data.possible && <SheetNote text={data.say ?? OFF} />}
      {state === Load.Ready && data.possible && data.versions.length === 0 && <SheetNote text={EMPTY} />}
      {state === Load.Ready &&
        data.versions.map((version) => (
          <SheetRow key={version.ref} title={version.title} note={[agoLine(ageOf(version.at, Date.now()), false), version.line].filter(Boolean).join(' · ')} chevron onPress={() => setAsked(version)} />
        ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.s3, paddingBottom: space.s4 },
  failure: { ...type.small, color: color.statusInk }
});
