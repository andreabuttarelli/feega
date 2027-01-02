import { router } from 'expo-router';
import type { FeegoLook } from '../../../packages/faces/src';
import { ArrowDown } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef } from 'react';
import { FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { firstOf, newMid, rememberFirst } from '../state/first-message';
import { ChatDetail, shown, type Row as ThreadRow } from '../state/detail';
import { foldImported } from '../state/fold-imported';
import { anchorOf, jumpShown, nextFollowing } from '../state/follow';
import { foldSteps } from '../state/fold-steps';
import { cardsOf } from '../state/connect-cards';
import { ConnectCards } from './ConnectCards';
import { Place, whereOf } from '../state/runs';
import { attachOf, withChip, withoutChip, type Context } from '../state/context';
import { carryDraft, useDraft } from '../state/draft-store';
import { afterQueue, injected, type Pending } from '../state/pending';
import { left, rowsOf, withSent } from '../state/queue';
import { statusOf, type ChatStatus } from '../state/status';
import { sentText } from '../state/sent';
import { applyEvent, withFirst, withoutLastSaid } from '../state/thread';
import { fitCloudPicture, fitPhotos } from '../device/photos';
import { bytesOf } from '../state/photo-fit';
import { Source, photoRows, type Photo } from '../state/photos';
import { PICTURE_NOT_SENT, PictureStatus, PictureSupport, TAKES_TEXT_ONLY, pictureSupport, uploadPicture } from '../cloud/pictures';
import { sendMessage } from '../transport/send-message';
import { useTransport } from '../transport/context';
import { lastModels, rememberModel, watchModels } from '../state/last-models';
import { chipOf } from '../state/models';
import { choicesOf, leadOf, modelLine, suggested, type Choice } from '../state/new-chat';
import { AWAY_NOTICE, isAway, readOnly } from '../transport/away';
import { ONE_CHAT } from '../state/one-chat';
import { openedFor } from '../state/open-trail';
import { MovePhase } from '../state/move-queue';
import { book, useLeg } from '../transport/trail-book';
import { modeOf } from '../transport/trail-leg';
import { Ask, briefOf } from '../transport/move-chat';
import { useMove, type Moving } from './use-move';
import { EventKind, ItemKind, NO_PROJECT, type Attach, type Item, type Queued, type SendPicture, type SentImage, type Thread } from '../transport/types';
import { TAP, color, face, font, radius, space } from '../theme';
import { useApp } from '../app-state';
import { consentNeeded } from '../state/ai-consent';
import { AgentsSheet } from './AgentsSheet';
import { ModelSheet } from './ModelSheet';
import { SHEET_SETTLE_MS } from './Sheet';
import { AiConsentSheet } from './AiConsentSheet';
import { useAiConsent } from './use-ai-consent';
import { AskCard, AskSize } from './AskCard';
import { BackgroundLine } from './BackgroundLine';
import { FeegoMenu, useFeegoDot } from './FeegoMenu';
import { EmptyChat } from './EmptyChat';
import { Reach } from '../state/empty-chat';
import { SwitchSheet } from './SwitchSheet';
import { UpgradeLine } from './UpgradeLine';
import { useRoster, useSetup, useThreads, useWho } from './use-crew';
import { Start, startOf } from '../state/home-start';
import { CLOUD_CHATS } from '../state/cloud-chats';
import { ChatPlace, CloudAccess, ComputerState, FreePlace, Route, freePlaceOf, routeOf } from '../state/chat-route';
import { chosenRow, CLOUD_PLACE, placesOf } from '../state/project-places';
import { hold, releaseHeld, sentAs, settleSent } from '../state/held-first';
import { restoreChips, restoreDeclined, restorePhotos, restoreText, takenPhotos } from '../state/taken';
import { recallVoice, rememberVoices } from './use-team';
import { CloudWaiting } from './CloudWaiting';
import { ownChatOf, projectChatId, projectOfChat } from '../cloud/chat-id';
import { KeptCloud, cloudRowOf, keptCloudOf } from '../cloud/cloud-row';
import { KeptStatus, getKept, keptUuidOf, listKept } from '../cloud/kept-chats';
import { keptTurnsToItems, withKeptTurns } from '../cloud/kept-list';
import { spaceOfChat } from '../cloud/personal';
import { SpaceState, useSpace } from '../cloud/use-space';
import { DirectOutcome, askDirect } from '../cloud/direct';
import { answeredAt, directAllowed, directTurns } from '../cloud/direct-allowed';
import { dropReply, keepReplies, liveReplies, showReply, watchReplies } from '../cloud/live-replies';
import { CLOUD_AGENT, startsIn } from '../cloud/wake';
import { useWake, wake } from '../cloud/use-wake';
import { Home } from '../projects';
import { AgentFace } from './AgentFace';
import { FEEGO, givenName } from '../state/speaker';
import { useHeld } from './use-held';
import { useProjectList } from './use-projects';
import { Message, WhereSheet } from './WhereSheet';
import { Composer, Delivery } from './Composer';
import { LaterComposer } from './LaterComposer';
import { ContextChips } from './ContextChips';
import { NewChatSheet } from './NewChatSheet';
import { ProjectSheet } from './ProjectSheet';
import { StartChips } from './StartChips';
import { PhotoStrip } from './PhotoStrip';
import { PictureViewer } from './PictureViewer';
import { CameraScreen } from './CameraScreen';
import { ReviewCard } from './ReviewCard';
import { QueueList } from './QueueList';
import { ChangesChip } from './ChangesChip';
import { ItemRow } from './rows/registry';
import { picturesOfChat, type Artifact } from '../state/artifacts';
import { RowContext } from './rows/env';
import { PlaceLine } from './PlaceLine';
import { Viewer } from './Viewer';
import { useDetail } from './use-detail';
import { useChatSpeaker } from './use-chat-speaker';
import { usePhotos } from './use-photos';
import { useReviews } from './use-reviews';
import { useWork, useWorkActions } from './use-work';

export const NEW_CHAT = 'new';

const SETTLE_MS = [100, 600];

const hidden = (item: Item): boolean => item.kind === ItemKind.User && item.origin === FEEGA_ORIGIN;

enum AboveLine {
  None,
  Work,
  Place,
  Upgrade
}

const aboveLineOf = ({ working, inWorktree, saved }: { working: boolean; inWorktree: boolean; saved: boolean }): AboveLine => {
  if (working) {
    return AboveLine.Work;
  }

  if (!saved) {
    return AboveLine.None;
  }

  return inWorktree ? AboveLine.Place : AboveLine.Upgrade;
};

const FEEGA_ORIGIN = 'feega';
const PENDING_TICK_MS = 500;
const THREADS_POLL_MS = 4000;
const SENDING = 'Sending…';
const WAITING_FACE = 28;
const COMPUTER_OFF = 'Goes when Feega is open on your computer.';
const WAIT_NOTE = 'Still getting ready. Try again in a moment.';

type Sent = { text: string; chips: Context[]; photos: Photo[]; held?: SendPicture[] };

let lastChoice: string | null = null;

export type DevSeed = { draft?: string; scroll?: number };

const SEED_SCROLL_MS = 1500;

const OPENING_NOTICE = 'Waiting for your computer…';
const HELD_NOTICE = 'The project did not open yet. Still trying.';
const TAKE_BACK = 'Take back';

export enum Writing {
  Now = 'now',
  Later = 'later'
}

type Props = { id: string; writing?: Writing; face?: FeegoLook; project?: string; on?: string; computer?: string; fixed?: boolean; seed?: DevSeed; onThread?: (thread: Thread) => void; onStatus?: (status: ChatStatus) => void };

export function ThreadView({ id, writing = Writing.Now, face: dressed, project, on, computer: pickedComputer, fixed = false, seed, onThread, onStatus }: Props) {
  const heldFirst = useHeld();
  const pinned = heldFirst[project ?? NO_PROJECT]?.computer;
  const chosen = pinned && on !== FreePlace.Cloud ? FreePlace.Computer : freePlaceOf(on);
  const free = id === NEW_CHAT ? chosen : FreePlace.Auto;
  const transport = useTransport();
  const consent = useAiConsent();
  const [consenting, setConsenting] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [working, setWorking] = useState(false);
  const [opening, setOpening] = useState(false);
  const [held, setHeld] = useState(false);
  const [queue, setQueue] = useState<Queued[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [chips, setChips] = useState<Context[]>([]);
  const [menu, setMenu] = useState(false);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set());
  const [viewer, setViewer] = useState<{ start: number; pictures: Artifact[] } | null>(null);
  const [draft, setDraft] = useDraft(id);
  const photos = usePhotos();
  const [uploading, setUploading] = useState(0);
  const [cloudPhotos, setCloudPhotos] = useState<PictureSupport>(PictureSupport.Unknown);
  const [looking, setLooking] = useState<number | null>(null);
  const [shooting, setShooting] = useState(false);
  const leg = useLeg(id);
  const setup = useSetup(id === NEW_CHAT ? null : leg.chat);
  const feegoDot = useFeegoDot(setup);
  const lastSent = useRef<Sent | null>(null);
  const heldPictures = useRef<SendPicture[] | null>(null);
  const draftNow = useRef(draft);
  draftNow.current = draft;
  const takeBack = useRef<() => void>(() => undefined);
  const waiting = useRef<Queued[]>([]);
  const mirrored = useRef(false);
  const removed = useRef(new Set<string>());
  const list = useRef<FlatList<ThreadRow>>(null);

  useEffect(() => {
    if (!__DEV__ || !seed) {
      return;
    }

    seed.draft && setDraft(seed.draft);
    const timer = setTimeout(() => seed.scroll && list.current?.scrollToOffset({ offset: seed.scroll, animated: false }), SEED_SCROLL_MS);

    return () => clearTimeout(timer);
  }, []);
  const screen = useRef<ComponentRef<typeof View>>(null);
  const [top, setTop] = useState(0);
  const [detail] = useDetail();
  const [info, setInfo] = useState<Thread | null>(null);
  const [picked, setTarget] = useState<Choice | null>(null);
  const [pickingProject, setPickingProject] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pickingModel, setPickingModel] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const { roster, ready } = useRoster();
  const known = useThreads();
  const { projects } = useProjectList();
  const { connected, linked, api, projectOpen } = useApp();
  const place = project ?? NO_PROJECT;
  const lead = useMemo(() => leadOf(roster.team, roster.providers, known, project), [roster, known, project]);
  const target = picked ?? (id === NEW_CHAT ? lead : null);
  const models = useSyncExternalStore(watchModels, lastModels, lastModels);
  const [managing, setManaging] = useState(false);
  const following = useRef(true);
  const dragging = useRef(false);
  const [away, setAway] = useState(false);
  const [loaded, setLoaded] = useState(id === NEW_CHAT);
  const [switching, setSwitching] = useState(false);
  const [switchFailure, setSwitchFailure] = useState('');
  const [epoch, setEpoch] = useState(0);
  const who = useWho(info, target);
  const speaker = useChatSpeaker(id, info && dressed ? { ...info, face: dressed } : info, target);
  const asker = givenName(speaker);
  const heldKey = id === NEW_CHAT && free !== FreePlace.Cloud ? place : null;
  const waitingFirst = heldKey === null ? undefined : heldFirst[heldKey];
  const heard = useRef(false);
  const drawn = useRef<string | null>(null);
  const carried = useRef<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [keptMachine, setKeptMachine] = useState<string | null>(null);
  const keptUuid = id === NEW_CHAT ? null : keptUuidOf(leg.chat);
  const arriving = useSyncExternalStore(watchReplies, liveReplies, liveReplies);
  useEffect(() => {
    if (id === NEW_CHAT) {
      return;
    }

    const same = drawn.current === id;
    drawn.current = id;
    let live = false;
    if (!same) {
      setItems([]);
      setLoaded(false);
      setKeptMachine(null);
      !keptUuid && transport.kept?.(id).then((saved) => !live && saved.length > 0 && (setItems(saved), setLoaded(true)));
    }

    if (carried.current !== id) {
      setQueue([]);
      setOpening(false);
      setHeld(false);
      setPending([]);
      setChips([]);
      photos.set([]);
      lastSent.current = null;
      waiting.current = [];
      mirrored.current = false;
      heard.current = false;
      keepReplies(waitingMids());
    }

    carried.current = null;
    if (keptUuid) {
      const client = api();
      if (!client) {
        setLoaded(true);

        return;
      }

      let cancelled = false;
      void getKept(client, keptUuid).then((reply) => {
        if (cancelled) {
          return;
        }

        if (reply.status === KeptStatus.Ok) {
          const { chat, turns } = reply.data;
          const updatedAt = Date.parse(chat.updatedAt) || 0;
          const firstUser = turns.find((turn) => turn.role === 'user');
          const keptInfo: Thread = {
            id,
            agent: chat.agentName || CLOUD_AGENT,
            title: firstUser?.text ?? '',
            last: '',
            updatedAt,
            createdAt: Date.parse(chat.createdAt) || updatedAt,
            running: false,
            project: project ?? ''
          };
          setKeptMachine(chat.machineChat);
          setInfo(keptInfo);
          onThread?.(keptInfo);
          setItems(keptTurnsToItems(turns));
        }

        keepReplies(waitingMids());
        setLoaded(true);
      });

      return () => {
        cancelled = true;
      };
    }

    let cancelled = false;
    const chatProject = projectOfChat(leg.chat);
    let baseHistory: Item[] | null = null;
    let keptTurns: Parameters<typeof withKeptTurns>[1] | null = null;
    transport.listThreads().then((threads) => {
      rememberVoices(threads);
      const found = threads.find((t) => t.id === id);
      found && (setInfo(found), onThread?.(found), heard.current || setWorking(found.running));
    });
    transport.history(id).then((history) => {
      if (cancelled) {
        return;
      }

      live = true;
      baseHistory = withFirst(history, firstOf(leg.chat)?.text ?? null, firstOf(leg.chat)?.mid);
      setItems(keptTurns ? withKeptTurns(baseHistory, keptTurns) : baseHistory);
      keepReplies(waitingMids());
      setLoaded(true);
    });
    if (CLOUD_CHATS && chatProject) {
      const client = api();
      if (client) {
        void listKept(client, chatProject).then((listed) => {
          if (cancelled || listed.status !== KeptStatus.Ok) {
            return;
          }

          const row = listed.data.find((one) => one.machineChat && (one.machineChat === leg.chat || one.machineChat === id || projectChatId(chatProject, ownChatOf(one.machineChat)) === leg.chat));
          if (!row) {
            return;
          }

          void getKept(client, row.id).then((reply) => {
            if (cancelled || reply.status !== KeptStatus.Ok) {
              return;
            }

            keptTurns = reply.data.turns;
            setItems((current) => withKeptTurns(current, reply.data.turns));
            setLoaded(true);
          });
        });
      }
    }

    const stopWatch = transport.watch(id, (event) => {
      if (event.kind === EventKind.Working || event.kind === EventKind.Finished) {
        heard.current = true;
        setWorking(event.kind === EventKind.Working && event.working);
        setOpening(event.kind === EventKind.Working && event.opening === true);
      }

      if (event.kind === EventKind.Held) {
        setHeld(event.held);

        return;
      }

      if (event.kind === EventKind.TakenBack) {
        setItems((current) => withoutLastSaid(current, event.text));
        setDraft(draftNow.current ? `${event.text}\n${draftNow.current}` : event.text);

        return;
      }

      if (event.kind === EventKind.Queue) {
        const gone = left(waiting.current, event.queue, removed.current);
        waiting.current = event.queue;
        setQueue(event.queue);
        setPending((current) => afterQueue(current, event.queue));
        gone.length > 0 && !mirrored.current && setItems((current) => withSent(current, gone));

        return;
      }

      live ||= event.kind === EventKind.Mirrored;
      mirrored.current ||= event.kind === EventKind.Mirrored;
      const unsent = event.kind === EventKind.Refused && event.of === 'ai-send';
      unsent && takeBack.current();
      setItems((current) => applyEvent(current, unsent ? { kind: EventKind.Unsent, text: event.text } : event));
    });

    return () => {
      cancelled = true;
      stopWatch();
    };
  }, [transport, id, epoch]);

  const asking = items.findLast((item) => item.kind === ItemKind.Permission);
  const status = statusOf({ running: working, waiting: asking !== undefined });

  useEffect(() => {
    if (id === NEW_CHAT) {
      return;
    }

    const read = () => transport.listThreads().then((found) => (rememberVoices(found), setThreads(found)), () => undefined);
    read();
    const timer = setInterval(read, THREADS_POLL_MS);

    return () => clearInterval(timer);
  }, [transport, id]);

  useEffect(() => {
    if (pending.length === 0) {
      return;
    }

    const timer = setInterval(() => {
      const { delivered, waiting: still } = injected(pending, Date.now());
      if (delivered.length === 0) {
        return;
      }

      setPending(still);
      !mirrored.current && setItems((current) => withSent(current, delivered.map((one) => ({ id: one.local, text: one.text, atNextStep: true }))));
    }, PENDING_TICK_MS);

    return () => clearInterval(timer);
  }, [pending]);

  useEffect(() => {
    const model = setup && chipOf(setup.configs).model;
    model && void rememberModel(setup.provider, model);
  }, [setup]);

  useEffect(() => onStatus?.(status), [status]);

  useEffect(() => (setViewer(null), setUnfolded(new Set())), [id]);

  useEffect(() => {
    const opening = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const closing = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setTyping(false));

    return () => (opening.remove(), closing.remove());
  }, []);

  const home = leg.project ?? project ?? info?.project ?? recallVoice(leg.chat)?.project;
  const own = useSpace();
  const lastSpace = useRef(own.space);
  lastSpace.current = own.space ?? lastSpace.current;
  const startSpace = own.space ?? (lastSpace.current && (free === FreePlace.Cloud || startsIn(wake, lastSpace.current.id)) ? lastSpace.current : null);
  const ownSpace = id === NEW_CHAT
    ? (project ? null : startSpace)
    : keptUuid && own.space && projectOfChat(leg.chat) === own.space.id
      ? own.space
      : spaceOfChat(leg.chat, info);
  const cloudProjectRow = cloudRowOf(projects, home, id === NEW_CHAT ? null : leg.chat);
  const keptCloud = keptCloudOf(id === NEW_CHAT ? null : leg.chat, cloudProjectRow, ownSpace);
  const keptWaiting = keptCloud === KeptCloud.Wait;
  const computerOnline = linked.some((link) => link.online);
  const startedInCloud = ownSpace !== null && free !== FreePlace.Computer && (id !== NEW_CHAT || startsIn(wake, ownSpace.id));
  const chatPlace = cloudProjectRow || startedInCloud || keptCloud !== null
    ? ChatPlace.CloudProject
    : id === NEW_CHAT && !project
      ? ChatPlace.NewNoProject
      : ChatPlace.ComputerProject;
  const route = routeOf({
    place: chatPlace,
    computer: computerOnline ? ComputerState.On : ComputerState.Off,
    cloud: CLOUD_CHATS && ownSpace ? CloudAccess.Has : CloudAccess.None,
    free
  });
  const cloudRow = CLOUD_CHATS && route === Route.Cloud ? (ownSpace ?? cloudProjectRow) : undefined;
  const hasCloud = CLOUD_CHATS && own.space !== null;

  useEffect(() => {
    if (!cloudRow) {
      setCloudPhotos(PictureSupport.Unknown);

      return;
    }
    const client = api();
    if (!client) {
      return;
    }

    let current = true;
    void pictureSupport(client, cloudRow.id).then((state) => current && setCloudPhotos(state), () => undefined);

    return () => {
      current = false;
    };
  }, [cloudRow?.id, api]);
  const places = placesOf({ chats: known, projects, linked, cloud: hasCloud });
  const currentRow = chosenRow(places, { project, computer: pickedComputer, inCloud: route === Route.Cloud });
  const currentPlace = currentRow?.place ?? null;
  const computerId = currentRow?.computer;
  const chosenOnline = linked.some((link) => link.online && (computerId === undefined || link.id === computerId));
  const waitingMids = (): string[] => (cloudRow ? wake.of(cloudRow.id).waiting.map((one) => one.mid) : []);
  const cloud = useWake(cloudRow ?? null);
  const opened = (created: string, startedIn?: string) => {
    void openedFor(book, created, startedIn ?? home ?? '', modeOf(ONE_CHAT)).then((result) => {
      if (result.stay) {
        drawn.current = result.id;
        carried.current = result.id;
        carryDraft(id, result.id);
        router.setParams({ id: result.id, ...(project && { project }), on: undefined });

        return;
      }

      router.replace({ pathname: '/thread/[id]', params: { id: result.id, ...(project && { project }) } });
    });
  };

  const answer = (permission: string, option: string | null) => {
    setItems((current) => applyEvent(current, { kind: EventKind.Answered, id: permission }));
    transport.answer(id, permission, option);
  };

  const cards = useMemo(() => cardsOf(items), [items]);
  const unsent = cloud?.waiting.filter((one) => one.chat === (id === NEW_CHAT ? null : leg.chat));
  const said: Item[] = useMemo(() => {
    if (waitingFirst) {
      return [{ kind: ItemKind.User, text: waitingFirst.text, context: null }];
    }

    const byMid = new Map((unsent ?? []).map((one) => [one.mid, one]));
    const seen = new Set<string>();
    const merged: Item[] = [];
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      merged.push(item);
      const mid = item.kind === ItemKind.User ? item.mids?.find((one) => byMid.has(one) || one in arriving) : undefined;
      if (!mid) {
        continue;
      }

      seen.add(mid);
      const reply = byMid.get(mid)?.reply ?? arriving[mid];
      if (reply && !answeredAt(items, index)) {
        merged.push({ kind: ItemKind.Agent, text: reply });
      }
    }

    for (const one of unsent ?? []) {
      if (seen.has(one.mid)) {
        continue;
      }

      merged.push({ kind: ItemKind.User, text: one.text, context: null, mids: [one.mid] });
      const reply = one.reply ?? arriving[one.mid];
      if (reply) {
        merged.push({ kind: ItemKind.Agent, text: reply });
      }
    }

    return merged;
  }, [waitingFirst, items, cloud, arriving]);
  const folded = useMemo(() => foldSteps(shown(foldImported(said.filter((item) => !hidden(item) || cards.has(item))), detail).filter((row) => row.item.kind !== ItemKind.Permission), unfolded), [said, cards, detail, unfolded]);
  const rows = folded.rows;
  const pictures = useMemo(() => picturesOfChat(items.flatMap((item) => (item.kind === ItemKind.Agent ? [item.text] : []))), [items]);
  const env = useMemo(
    () => ({
      chat: id,
      cwd: info?.cwd,
      who: asker,
      pictures,
      detail,
      lastKey: String(items.length - 1),
      answer,
      again: () => {
        const text = draftNow.current.trim();
        if (!text) {
          return;
        }

        setItems((current) => applyEvent(current, { kind: EventKind.Retried }));
        setDraft('');
        void send(text);
      },
      retry: () => (setItems((current) => applyEvent(current, { kind: EventKind.Retried })), transport.retry(id)),
      openChat: (chat: string) => router.push(`/thread/${chat}`),
      steps: folded.steps,
      opened: unfolded,
      toggleSteps: (key: string) => setUnfolded((current) => (current.has(key) ? new Set([...current].filter((one) => one !== key)) : new Set([...current, key]))),
      openViewer: (start: number) => setViewer({ start, pictures })
    }),
    [detail, items, transport, id, pictures, folded.steps, unfolded, asker]
  );

  const followEnd = () => following.current && list.current?.scrollToEnd({ animated: false });
  const filled = rows.length > 0;

  useEffect(() => {
    if (!filled) {
      return;
    }

    const timers = SETTLE_MS.map((ms) => setTimeout(followEnd, ms));

    return () => timers.forEach(clearTimeout);
  }, [id, filled]);
  const reviews = useReviews(id === NEW_CHAT ? null : id);
  const work = useWork(threads, id);
  const where = whereOf(id, work.runs);
  const aboveLine = aboveLineOf({ working: work.items.length > 0, inWorktree: where.place === Place.Worktree, saved: id !== NEW_CHAT });

  const act = useWorkActions();

  takeBack.current = () => {
    const sent = lastSent.current;
    if (sent === null) {
      return;
    }

    lastSent.current = null;
    setItems((current) => withoutLastSaid(current, sent.text));
    setDraft(restoreText(sent.text, draftNow.current));
    setChips((current) => restoreChips(sent.chips, current));
    photos.set(restorePhotos([...(sent.held ?? []), ...sent.photos], photos.photos));
  };

  const picturesOf = async (sent: Sent, attach: Attach, chat: string): Promise<SendPicture[] | null> => {
    if (sent.photos.length === 0) {
      return [];
    }

    try {
      return await fitPhotos(sent.photos, bytesOf(sendMessage(chat, sent.text, attach)));
    } catch (error) {
      takeBack.current();
      photos.tell(String((error as Error).message ?? error));

      return null;
    }
  };

  const suggestion = suggested(choicesOf(roster.team, roster.providers, ''), known);
  const start = cloudRow ? Start.Go : startOf({ connected, online: chosenOnline, ready, agent: (target ?? suggestion) !== null });

  const recentCloud = CLOUD_CHATS
    ? [...projects].filter((row) => row.where === Home.Cloud).sort((a, b) => b.usedAt - a.usedAt)[0]?.name
    : undefined;

  useEffect(() => {
    if (heldKey !== null && !waitingFirst) {
      settleSent(heldKey);
    }
  }, [id, place, heldKey]);

  useEffect(() => {
    if (id === NEW_CHAT && cloudRow && !wake.of(cloudRow.id).waiting.some((one) => one.chat === null)) {
      wake.settle(cloudRow.id);
    }
  }, [id, cloudRow?.id]);

  useEffect(() => {
    const created = heldKey === null ? undefined : sentAs(heldKey);
    if (id !== NEW_CHAT || heldKey === null || waitingFirst || !created) {
      return;
    }

    settleSent(heldKey);
    opened(created, project);
  }, [id, place, heldKey, waitingFirst]);

  useEffect(() => {
    const made = cloudRow && cloud?.phase !== undefined ? wake.sentAs(cloudRow.id) : undefined;
    if (id !== NEW_CHAT || !cloudRow || !made) {
      return;
    }

    wake.settle(cloudRow.id);
    opened(made, project ?? '');
  }, [id, cloud]);

  useEffect(() => {
    const moved = keptUuid ? wake.movedTo(leg.chat) : undefined;
    if (!moved) {
      return;
    }

    opened(moved, project ?? '');
  }, [leg.chat, keptUuid, cloud]);

  useEffect(() => {
    id === NEW_CHAT && field.current?.focus();
  }, [id]);

  const computer = linked.find((one) => leg.chat.startsWith(`${one.id}|`));
  const computerOff = cloudRow ? false : id === NEW_CHAT ? start === Start.Hold : computer !== undefined && !computer.online;

  const giveBack = (messages: Moving[], error: unknown) => {
    const texts = messages.map((one) => one.text);
    const last = lastSent.current;
    setPending((current) => current.filter((one) => !texts.includes(one.text)));
    setItems((current) => messages.reduceRight((left, one) => withoutLastSaid(left, sentText(one.text, one.attach.files)), current));
    const projectOpened = move.leaving();
    projectOpened && setItems((current) => applyEvent(current, { kind: EventKind.Unsent, text: String((error as Error).message ?? error) }));
    setDraft([...texts, draftNow.current].filter(Boolean).join('\n'));
    if (last && texts.at(-1) === last.text) {
      lastSent.current = null;
      setChips((current) => restoreChips(last.chips, current));
      photos.set(restorePhotos([...(last.held ?? []), ...last.photos], photos.photos));
    }
  };

  const sendAgain = () => {
    const text = draftNow.current;
    move.choose(move.target);
    if (text) {
      setDraft('');
      void deliver(text);
    }
  };

  const moveTarget = target?.target ?? (cloudRow || !info ? (suggestion?.target ?? null) : { provider: info.agent, ...(info.slug && { slug: info.slug }) });
  const providerIn = (name: string): string => (cloudRow || (CLOUD_CHATS && projects.some((row) => row.name === name && row.where === Home.Cloud)) ? CLOUD_AGENT : (moveTarget?.provider ?? ''));

  const startLine = modelLine(cloudRow ? CLOUD_AGENT : (target?.target.provider ?? ''), roster.providers, models);
  const choosingStart = id === NEW_CHAT && !waitingFirst && !unsent?.length && items.length === 0 && writing === Writing.Now;

  const move = useMove<Moving>(id, {
    from: home ?? '',
    target: moveTarget,
    projects,
    send: (chat, { text, attach }) => {
      const cloudProject = projectOfChat(chat);

      return cloudProject ? wake.send(cloudProject, { mid: attach.mid ?? newMid(), text, chat, at: Date.now() }) : transport.send(chat, text, attach);
    },
    onUnsent: giveBack
  });

  const chatProvider = move.bound
    ? providerIn(move.target)
    : cloudRow
      ? CLOUD_AGENT
      : (id === NEW_CHAT ? target?.target.provider : info?.agent) ?? '';

  const send = (text: string) => {
    if (keptWaiting) {
      if (consentNeeded({ provider: chatProvider, granted: consent.granted })) {
        setConsenting(text);

        return;
      }

      void deliver(text);

      return Delivery.Kept;
    }

    if (cloudRow || id !== NEW_CHAT || start === Start.Go || start === Start.Hold) {
      void sendNow(text);

      return;
    }

    start === Start.Ask && own.state !== SpaceState.Opening ? (recentCloud ? setPickingProject(true) : setChoosing(true)) : setItems((current) => applyEvent(current, { kind: EventKind.Failed, text: WAIT_NOTE }));

    return Delivery.Kept;
  };

  const sendNow = async (text: string) => {
    if (consentNeeded({ provider: chatProvider, granted: consent.granted })) {
      setConsenting(text);

      return;
    }

    await deliver(text);
  };

  useEffect(() => {
    if (id !== NEW_CHAT || heldKey === null || !cloudRow || !waitingFirst) {
      return;
    }

    void releaseHeld(heldKey).then((message) => {
      if (!message) {
        return;
      }
      if (consentNeeded({ provider: chatProvider, granted: consent.granted })) {
        heldPictures.current = message.pictures ?? null;
        setDraft([message.text, draftNow.current].filter(Boolean).join('\n'));

        return;
      }

      void deliver(message.text, message.pictures);
    });
  }, [id, heldKey, cloudRow?.id, waitingFirst?.mid]);

  const allowAi = () => {
    const text = consenting;
    const pictures = heldPictures.current;
    heldPictures.current = null;
    consent.allow(chatProvider);
    setConsenting(null);
    text !== null && void deliver(text, pictures ?? undefined);
  };

  const declineAi = () => {
    const declined = restoreDeclined(consenting, heldPictures.current, draftNow.current, photos.photos);
    heldPictures.current = null;
    setDraft(declined.text);
    photos.set(declined.photos);
    setConsenting(null);
  };

  const deliver = async (text: string, held?: readonly SendPicture[]) => {
    if (keptWaiting) {
      setDraft(text);
      setItems((current) => applyEvent(current, { kind: EventKind.Unsent, text: WAIT_NOTE }));

      return;
    }

    const attach = attachOf(chips);
    const heldPhotos = held ?? [];
    const sendingHeld = heldPhotos.length > 0;
    const taken = takenPhotos(photos.photos, heldPhotos);
    const sent: Sent = { text, chips: [...chips], photos: sendingHeld ? [] : [...photos.photos], ...(sendingHeld && { held: [...heldPhotos] }) };
    const sourcePhotos: readonly (Photo | SendPicture)[] = taken.sent;
    lastSent.current = sent;
    setChips([]);
    if (taken.left !== photos.photos) {
      photos.set(taken.left);
    }
    const mid = newMid();
    const leaving = move.leaving();
    if (cloudRow && !leaving) {
      const client = api();
      const ids: string[] = [];
      const shownPictures: SentImage[] = [];
      if (sourcePhotos.length > 0) {
        if (!client) {
          takeBack.current();
          photos.tell(PICTURE_NOT_SENT);

          return;
        }
        setUploading(sourcePhotos.length);
        try {
          for (const source of sourcePhotos) {
            photos.tell(`Sending picture ${ids.length + 1} of ${sourcePhotos.length}…`);
            const fitted = 'data' in source ? source : await fitCloudPicture(source);
            const result = await uploadPicture(client, cloudRow.id, fitted);
            if (result.status === PictureStatus.NotOffered) {
              setCloudPhotos(PictureSupport.TextOnly);
              takeBack.current();
              photos.tell(TAKES_TEXT_ONLY);

              return;
            }
            if (result.status !== PictureStatus.Ok) {
              takeBack.current();
              photos.tell(result.message);

              return;
            }
            ids.push(result.id);
            shownPictures.push({ cloudId: result.id, mimeType: result.mimeType, uri: 'data' in source ? `data:${fitted.mimeType};base64,${fitted.data}` : source.uri });
          }
        } catch (error) {
          takeBack.current();
          photos.tell(String((error as Error).message ?? error));

          return;
        } finally {
          setUploading(0);
        }
      }
      photos.tell(null);
      setItems((current) => applyEvent(current, { kind: EventKind.Said, text, context: null, ...(shownPictures.length > 0 && { images: shownPictures }), mid }));
      const targetId = id === NEW_CHAT ? null : leg.chat;
      const waitingNow = wake.of(cloudRow.id).waiting;
      const canAnswer = directAllowed({
        signedIn: client !== null,
        cloud: cloudRow !== undefined,
        chat: targetId,
        agent: info?.agent ?? null,
        files: attach.files.length,
        context: attach.context,
        photos: sourcePhotos.length,
        chips: sent.chips.length,
        open: projectOpen(cloudRow.id),
        waiting: waitingNow,
        loaded,
        items
      });
      const message = { mid, text, chat: targetId, at: Date.now(), ...(keptUuid && { kept: keptUuid }), ...(keptMachine && { machineChat: keptMachine }), ...(ids.length > 0 && { pictures: ids }) };
      if (!canAnswer) {
        void wake.send(cloudRow.id, message);

        return;
      }

      const turns = targetId === null ? directTurns([], waitingNow, text, ids) : directTurns(items.filter((item) => !hidden(item)), waitingNow, text, ids);
      const answer = askDirect({
        api: client!,
        project: cloudRow.id,
        turns,
        onText: (partial) => showReply(mid, partial)
      }).then((result) => {
        if (result.outcome === DirectOutcome.Answered) {
          showReply(mid, result.text);

          return result.text;
        }

        dropReply(mid);

        return null;
      });
      void wake.send(cloudRow.id, message, answer);

      return;
    }

    if (id === NEW_CHAT && heldKey !== null && start === Start.Hold) {
      let heldPictures: SendPicture[] | undefined;
      if (sent.photos.length > 0) {
        try {
          heldPictures = await fitPhotos(sent.photos, bytesOf({ kind: 'ai-send', text, context: null, images: [], chat: '' }));
        } catch (error) {
          takeBack.current();
          photos.tell(String((error as Error).message ?? error));

          return;
        }
      }
      await hold(heldKey, { text, mid, at: Date.now(), ...(target && { target: target.target }), ...((project || free === FreePlace.Computer) && computerId && { computer: computerId }), ...(heldPictures?.length && { pictures: heldPictures }) });

      return;
    }

    if (id === NEW_CHAT) {
      const first = sentText(text, attach.files);
      setItems([{ kind: ItemKind.User, text: first, context: attach.context }]);
      setWorking(true);
      transport.start(text, target ? { ...target.target, project: place, ...(computerId && { computer: computerId }) } : undefined, { ...attach, mid }).then((created) => (rememberFirst(created, first, mid), opened(created, project)),(error) => (setItems(applyEvent([], { kind: EventKind.Failed, text: String(error.message ?? error) })), setWorking(false), takeBack.current()));

      return;
    }

    const pictures = await picturesOf(leaving ? { ...sent, text: briefOf(items, text, Ask.New) } : sent, attach, id);
    if (pictures === null) {
      return;
    }

    const shown = sent.photos.map((photo) => ({ uri: photo.uri }));
    working && !leaving ? setPending((current) => [...current, { local: `local:${Date.now()}:${current.length}`, text, sentAt: Date.now() }]) : setItems((current) => applyEvent(current, { kind: EventKind.Said, text: sentText(text, attach.files), context: attach.context, images: shown, mid }));
    const queuedSend = ONE_CHAT ? move.holdOrSend({ text, attach: { ...attach, pictures, mid } }, items) : transport.send(id, text, { ...attach, pictures, mid });
    if (queuedSend === null) {
      return;
    }

    queuedSend.catch((error) => {
      setPending((current) => current.filter((one) => one.text !== text));
      setItems((current) => applyEvent(current, { kind: EventKind.Unsent, text: String(error.message ?? error) }));
      takeBack.current();
    });
  };

  const unqueue = (queued: string) => {
    removed.current.add(queued);
    transport.unqueue(id, queued);
  };

  const waitingRows = [...rowsOf(queue), ...pending.map((one) => ({ id: one.local, text: one.text, when: SENDING, locked: true }))];

  const surface = writing === Writing.Later ? styles.bare : styles.screen;

  return (
    <View ref={screen} style={surface} onLayout={() => screen.current?.measureInWindow((_x: number, y: number) => setTop(y))}>
    <KeyboardAvoidingView style={surface} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={top}>
      <RowContext.Provider value={env}>
        <View style={styles.listBox}>
        <FlatList
          ref={list}
          data={rows}
          keyExtractor={(row) => row.key}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: space.s4 }} />}
          renderItem={({ item: row }) => (
            <View style={styles.entry}>
              {!hidden(row.item) && <ItemRow item={row.item} rowKey={row.key} />}
              {cards.has(row.item) && <ConnectCards apps={cards.get(row.item)!} />}
              {row.changes && <ChangesChip diffs={row.changes} />}
            </View>
          )}
          ListFooterComponent={
            <View style={styles.reviews} onLayout={() => requestAnimationFrame(followEnd)}>
              {reviews.map((set) => (
                <ReviewCard key={set.id} set={set} />
              ))}
              {computerOff && rows.at(-1)?.item.kind === ItemKind.User && (
                <View style={styles.waiting}>
                  <AgentFace look={(speaker ?? FEEGO).look} size={WAITING_FACE} />
                  <Text style={styles.waitingText}>{COMPUTER_OFF}</Text>
                </View>
              )}
              {cloudRow && cloud && <CloudWaiting wake={cloud} speaker={speaker ?? FEEGO} onRetry={() => void wake.retry(cloudRow.id)} answering={cloud.waiting.every((one) => one.reply !== undefined || one.mid in arriving)} />}
              {ONE_CHAT && move.phase === MovePhase.Opening ? <Text style={styles.moveNote}>{`Opening ${move.target}…`}</Text> : null}
              {ONE_CHAT && move.phase === MovePhase.Failed ? (
                <View style={styles.held}>
                  <Text style={styles.heldText}>{move.failure}</Text>
                  <Pressable style={styles.takeBack} onPress={sendAgain} accessibilityRole="button" accessibilityLabel="Try again">
                    <Text style={styles.takeBackText}>Try again</Text>
                  </Pressable>
                </View>
              ) : null}
              <Text style={styles.working}>{opening ? OPENING_NOTICE : working && detail === ChatDetail.Conversation ? 'Working…' : ''}</Text>
            </View>
          }
          ListEmptyComponent={loaded && !working && !isAway(leg.chat) ? <EmptyChat onSuggest={setDraft} speaker={speaker} project={home} reach={ownSpace && cloudRow ? Reach.ChatOnly : Reach.Projects} /> : undefined}
          onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
            following.current = nextFollowing({ before: following.current, scroll: { offset: contentOffset.y, content: contentSize.height, viewport: layoutMeasurement.height }, dragging: dragging.current });
            setAway(!following.current);
            dragging.current && contentOffset.y < layoutMeasurement.height && transport.older?.(id);
          }}
          maintainVisibleContentPosition={anchorOf({ away })}
          onScrollBeginDrag={() => (dragging.current = true)}
          onScrollEndDrag={() => (dragging.current = false)}
          scrollEventThrottle={64}
          onContentSizeChange={() => following.current && list.current?.scrollToEnd({ animated: working })}
          onLayout={() => following.current && list.current?.scrollToEnd({ animated: false })}
          keyboardDismissMode="interactive"
          contentInsetAdjustmentBehavior="automatic"
        />
        {jumpShown({ following: !away, rows: rows.length }) && (
          <Pressable style={styles.jump} onPress={() => (following.current = true, setAway(false), list.current?.scrollToEnd({ animated: true }))} accessibilityRole="button" accessibilityLabel="Jump to the latest message">
            <ArrowDown size={18} color={color.text} />
          </Pressable>
        )}
        </View>
      </RowContext.Provider>
      {asking?.kind === ItemKind.Permission && <AskCard ask={asking} cwd={info?.cwd} who={asker} size={typing ? AskSize.Compact : AskSize.Full} onAnswer={answer} onMore={Keyboard.dismiss} />}
      <QueueList rows={waitingRows} onEdit={(queued, text) => transport.editQueued(id, queued, text)} onRemove={unqueue} />
      {aboveLine === AboveLine.Work && (
        <View style={styles.gutter}>
          <BackgroundLine items={work.items} onOpen={act.open} onStop={act.stop} />
        </View>
      )}
      {aboveLine === AboveLine.Place && <PlaceLine where={where} onOpen={(run) => router.push({ pathname: '/run/[id]', params: { id: run } })} />}
      {aboveLine === AboveLine.Upgrade && <UpgradeLine thread={id} setup={setup} />}
      {held && (
        <View style={styles.held}>
          <Text style={styles.heldText}>{HELD_NOTICE}</Text>
          <Pressable style={styles.takeBack} onPress={() => transport.takeBack?.(id)} accessibilityRole="button" accessibilityLabel={TAKE_BACK}>
            <Text style={styles.takeBackText}>{TAKE_BACK}</Text>
          </Pressable>
        </View>
      )}
      {choosingStart ? <StartChips project={project} place={currentPlace} fixed={fixed} model={startLine} onProject={() => (Keyboard.dismiss(), setPickingProject(true))} onModel={cloudRow ? (setup ? () => setPickingModel(true) : undefined) : () => setPicking(true)} /> : null}
      {readOnly(leg.chat, info) ? (
        <Text style={styles.away}>{AWAY_NOTICE}</Text>
      ) : writing === Writing.Later ? (
        <LaterComposer />
      ) : (
        <Composer
          value={draft}
          onChange={setDraft}
          dot={feegoDot}
          above={
            <>
              <PhotoStrip photos={photos.photos} preparing={photos.preparing + uploading} notice={photos.notice} onOpen={setLooking} onRemove={photos.remove} />
              <ContextChips chips={chips} onRemove={(chip) => setChips((current) => withoutChip(current, chip))} />
            </>
          }
          inputRef={field}
          onSend={send}
          onStop={() => transport.stop(id)}
          onAdd={() => setMenu(true)}
          working={working}
          placeholder={working ? 'Add a message' : undefined}
        />
      )}
      {menu && (
        <FeegoMenu
          thread={id === NEW_CHAT ? null : id}
          info={info}
          target={target}
          setup={setup}
          add={{
            chips,
            photoRows: cloudRow ? (cloudPhotos === PictureSupport.TextOnly ? { disabled: true, hint: TAKES_TEXT_ONLY } : { disabled: false, hint: null }) : photoRows(id === NEW_CHAT ? null : (setup?.images ?? true)),
            onPick: (chip) => setChips((current) => withChip(current, chip)),
            onPhotos: (source) => (setMenu(false), setTimeout(() => (source === Source.Camera ? setShooting(true) : void photos.add(source)), SHEET_SETTLE_MS)),
            onOpenChat: (chat) => router.push(`/thread/${chat}`)
          }}
          onPickAgent={() => setTimeout(() => setPicking(true), SHEET_SETTLE_MS)}
          onSwitchAgent={() => setTimeout(() => (setSwitchFailure(''), setSwitching(true)), SHEET_SETTLE_MS)}
          onClose={() => setMenu(false)}
        />
      )}
    </KeyboardAvoidingView>
    {choosing && (
      <WhereSheet
        message={Message.Waiting}
        onClose={() => setChoosing(false)}
      />
    )}
    {pickingProject && <ProjectSheet project={project} place={currentPlace} computer={computerId} cloud={hasCloud} onPick={(name, place, computer) => router.setParams({ project: name, computer, on: name ? undefined : place === CLOUD_PLACE ? FreePlace.Cloud : FreePlace.Computer })} onClose={() => setPickingProject(false)} />}
    {picking && !managing && (
      <NewChatSheet
        selected={target?.id ?? lastChoice}
        onPick={(choice) => ((lastChoice = choice.id), setTarget(choice), setPicking(false))}
        onManage={() => setManaging(true)}
        onClose={() => (setPicking(false), target === null && id === NEW_CHAT && router.back())}
      />
    )}
    {switching && (
      <SwitchSheet
        now={{ provider: info?.agent ?? '', slug: info?.slug ?? null }}
        busy={working}
        failure={switchFailure}
        onSwitch={(choice) => transport.switchAgent(id, choice.target).then(() => (setSwitching(false), setEpoch((n) => n + 1)), (error) => setSwitchFailure(String(error.message ?? error)))}
        onClose={() => setSwitching(false)}
      />
    )}
    {consenting !== null && <AiConsentSheet provider={chatProvider} onAllow={allowAi} onDecline={declineAi} />}
    {pickingModel && setup ? <ModelSheet thread={id} setup={setup} agentName="Feega" onClose={() => setPickingModel(false)} /> : null}
    {managing && <AgentsSheet onClose={() => setManaging(false)} />}
    {viewer && <Viewer chat={id} pictures={viewer.pictures} start={viewer.start} onClose={() => setViewer(null)} />}
    {shooting && <CameraScreen onUse={(uri) => (setShooting(false), void photos.addShot(uri))} onClose={() => setShooting(false)} />}
    {looking !== null && <PictureViewer chat={id} images={photos.photos.map((photo) => ({ uri: photo.uri }))} start={looking} onClose={() => setLooking(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  waiting: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  waitingText: { flexShrink: 1, color: color.text3, fontFamily: face.body, fontSize: font.small },
  screen: { flex: 1, backgroundColor: color.panel },
  bare: { flex: 1 },
  listBox: { flex: 1 },
  list: { paddingHorizontal: space.gutter, paddingVertical: space.s4 },
  gutter: { paddingHorizontal: space.gutter },
  entry: { gap: space.s2 },
  reviews: { gap: space.s3, paddingTop: space.s4 },
  jump: { position: 'absolute', right: space.s4, bottom: space.s3, width: 44, height: 44, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: color.tile },
  held: { flexDirection: 'row', alignItems: 'center', gap: space.s3, paddingHorizontal: space.gutter },
  heldText: { flex: 1, color: color.text3, fontFamily: face.body, fontSize: font.label },
  takeBack: { minHeight: TAP, justifyContent: 'center', paddingHorizontal: space.s4, borderRadius: radius.full, backgroundColor: color.tile },
  takeBackText: { color: color.text, fontFamily: face.strong, fontSize: font.label },
  away: { color: color.text3, fontFamily: face.body, fontSize: font.label, textAlign: 'center', padding: space.s4 },
  moveNote: { color: color.text3, fontFamily: face.body, fontSize: font.label, textAlign: 'center', paddingVertical: space.s2 },
  working: { paddingTop: space.s3, color: color.text3, fontFamily: face.body, fontSize: font.label },
});
