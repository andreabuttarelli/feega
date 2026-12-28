import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { ageOf } from '../age';
import { agoLine } from '../state/home';
import { useTransport } from '../transport/context';
import type { Comment, Comments } from '../transport/types';
import { color, face, font, radius, space, type } from '../theme';
import { Button, ButtonLook } from './Button';
import { Sheet, SheetSize } from './Sheet';
import { SheetNote } from './SheetRow';
import { Load, useLoad } from './use-load';

const NONE: Comments = { enabled: true, comments: [] };
const OFF = 'This project has no shared comments. Turn on sharing in Feega on your computer to use them.';
const EMPTY = 'No comments yet.';
const MAX_ANSWER = 4000;

type SaidProps = { comment: Comment };

function Said({ comment }: SaidProps) {
  return (
    <View style={styles.said}>
      <Text style={styles.who}>{comment.author} · {agoLine(ageOf(comment.at, Date.now()), false)}{comment.resolved ? ' · resolved' : ''}</Text>
      <Text style={type.body}>{comment.body}</Text>
    </View>
  );
}

type AnswerProps = { thread: string; comment: Comment; onSent: (comments: Comments) => void; onCancel: () => void };

function Answer({ thread, comment, onSent, onCancel }: AnswerProps) {
  const transport = useTransport();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  const send = () => {
    setBusy(true);
    setFailure('');
    transport.answerComment(thread, comment, text.trim()).then(onSent, (reason: Error) => (setFailure(reason.message), setBusy(false)));
  };

  return (
    <View style={styles.answer}>
      <TextInput style={styles.input} value={text} onChangeText={setText} editable={!busy} maxLength={MAX_ANSWER} placeholder="Write an answer" placeholderTextColor={color.text3} multiline autoFocus accessibilityLabel={`Answer ${comment.author}`} />
      {failure !== '' && <Text style={styles.failure} accessibilityRole="alert">Not sent. {failure}</Text>}
      <Button label={busy ? 'Sending…' : 'Send answer'} disabled={busy || text.trim() === ''} onPress={send} />
      <Button label="Cancel" look={ButtonLook.Secondary} disabled={busy} onPress={onCancel} />
    </View>
  );
}

type Props = { thread: string; onClose: () => void };

export function CommentsSheet({ thread, onClose }: Props) {
  const transport = useTransport();
  const { state, data, error, reload } = useLoad(() => transport.comments(thread), NONE, [transport, thread]);
  const [sent, setSent] = useState<Comments | null>(null);
  const [answering, setAnswering] = useState<string | null>(null);
  const { enabled, comments } = sent ?? data;
  const roots = comments.filter((one) => one.parent === null);

  return (
    <Sheet title="Comments" onClose={onClose} size={SheetSize.Tall}>
      {state === Load.Loading && <SheetNote text="Looking for comments" />}
      {state === Load.Failed && (
        <View style={styles.answer}>
          <Text style={styles.failure} accessibilityRole="alert">{error}</Text>
          <Button label="Try again" look={ButtonLook.Secondary} onPress={reload} />
        </View>
      )}
      {state === Load.Ready && !enabled && <SheetNote text={OFF} />}
      {state === Load.Ready && enabled && roots.length === 0 && <SheetNote text={EMPTY} />}
      {state === Load.Ready &&
        roots.map((root) => (
          <View key={root.id} style={styles.thread}>
            <Said comment={root} />
            {comments
              .filter((one) => one.parent === root.id)
              .map((one) => (
                <View key={one.id} style={styles.nested}>
                  <Said comment={one} />
                </View>
              ))}
            {answering === root.id ? (
              <Answer thread={thread} comment={root} onSent={(next) => (setSent(next), setAnswering(null))} onCancel={() => setAnswering(null)} />
            ) : (
              <Button label="Answer" look={ButtonLook.Secondary} onPress={() => setAnswering(root.id)} />
            )}
          </View>
        ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  thread: { gap: space.s3, paddingVertical: space.s4, borderBottomWidth: 1, borderBottomColor: color.divider },
  said: { gap: space.s1 },
  who: { ...type.small, color: color.text3 },
  nested: { paddingLeft: space.s4, borderLeftWidth: 1, borderLeftColor: color.divider },
  answer: { gap: space.s3 },
  input: { minHeight: 96, padding: space.s3, borderWidth: 1, borderColor: color.fieldBorder, borderRadius: radius.lg, backgroundColor: color.input, color: color.text, fontFamily: face.body, fontSize: font.body, textAlignVertical: 'top' },
  failure: { ...type.small, color: color.statusInk }
});
