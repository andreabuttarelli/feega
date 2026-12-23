import { tokensOfPenpot } from '@feega/live-edit/penpot-tokens';
import { tokenReview, type ReviewDeps } from '../token-review';
import { PenpotError, PenpotFailure, penpotFile, penpotInstanceOf, penpotLinkOf, type PenpotLink } from './client';
import { KeySource, Outcome, Release, type ChosenKey, type PenpotCredentials, type TypedKey } from './credentials';
import { DEFAULT_INSTANCE } from './hosts';
import { penpotScene, type PenpotScene } from '../penpot-paste/penpot-scene';
import { boardEntryOf, boardsOf } from './file-outline';
import { EnvConsent, PenpotStep, type BoardChoice, type PenpotView } from './penpot-view';

const BAD_LINK_TEXT = 'That is not a Penpot file link. Open the file in Penpot and copy the address.';
const NO_SELECTION_TEXT = 'Select an element in the page first. The board goes right after it.';
const NO_BOARD_TEXT = 'This Penpot file has no such board. Pick one from the list.';
export const INSECURE_TEXT = 'Feega sends a Penpot access token only over https, or over http to this computer or a private network address.';
export const UNCONFIRMED_TEXT = 'Feega has not been told to send a Penpot access token to this host. Open Import from Penpot in Feega once and confirm it.';
const BAD_INSTANCE_TEXT = 'That is not a Penpot address. Use the address you open Penpot at, like https://design.penpot.app.';

export const TEXT_OF_FAILURE: Record<PenpotFailure, string> = {
  [PenpotFailure.Refused]: 'Penpot refused that access token. It may have expired.',
  [PenpotFailure.NotFound]: 'Penpot has no such file, or this access token cannot open it.',
  [PenpotFailure.RateLimited]: 'Penpot is limiting requests for this account. Try again later.',
  [PenpotFailure.NotPenpot]: 'That address did not answer like Penpot. A login page or a bot check may be in the way.',
  [PenpotFailure.Unreachable]: 'Penpot could not be reached. Check the address and try again.',
  [PenpotFailure.TooLarge]: 'That Penpot file is too large to read here.'
};

export enum HostPlace {
  Local = 'local',
  Cloud = 'cloud'
}

const UNREACHABLE_TEXT: Record<HostPlace, string> = {
  [HostPlace.Local]: TEXT_OF_FAILURE[PenpotFailure.Unreachable],
  [HostPlace.Cloud]: 'Penpot could not be reached from Feega Cloud, which reaches only public addresses. For a Penpot on your own network, use the extension or npx feega.'
};

const failureTextsOf = (place: HostPlace): Record<PenpotFailure, string> => ({ ...TEXT_OF_FAILURE, [PenpotFailure.Unreachable]: UNREACHABLE_TEXT[place] });

const STEP_OF_FAILURE: Record<PenpotFailure, PenpotStep> = {
  [PenpotFailure.Refused]: PenpotStep.Key,
  [PenpotFailure.NotFound]: PenpotStep.File,
  [PenpotFailure.RateLimited]: PenpotStep.File,
  [PenpotFailure.NotPenpot]: PenpotStep.File,
  [PenpotFailure.Unreachable]: PenpotStep.File,
  [PenpotFailure.TooLarge]: PenpotStep.File
};

const boardNote = (count: number) => (count ? `${count} left out: images and embedded SVG are not written into code.` : undefined);

const leftOutNote = (count: number) => (count ? `${count} left out: not a colour, font, size, radius, spacing or shadow, or a value Feega cannot work out.` : undefined);

export type Pasted = { ok: true } | { ok: false; reason: string };
export type PenpotHostDeps = ReviewDeps & { place: HostPlace; credentials: PenpotCredentials; shown: (view: PenpotView) => unknown; paste: (at: string, scene: PenpotScene) => Promise<Pasted> };
type Opened = { link: PenpotLink; file: unknown; boards: BoardChoice[] };

function choicesOf(file: unknown, linked: string | undefined): BoardChoice[] {
  const choices = boardsOf(file).pages.flatMap((page) => page.boards.map((board) => ({ ...board, page: page.name })));
  const nested = linked && !choices.some((choice) => choice.id === linked) ? boardEntryOf(file, linked) : null;

  return nested ? [nested, ...choices] : choices;
}

export function penpotHost({ place, credentials, shown, paste, scan, write }: PenpotHostDeps) {
  const review = tokenReview({ scan, write });
  const failureText = failureTextsOf(place);
  let typed: TypedKey | null = null;
  let pending: string | null = null;
  let opened: Opened | null = null;

  async function open(): Promise<void> {
    const env = await credentials.env();
    const instance = env.base ?? DEFAULT_INSTANCE;
    const chosen = await credentials.keyFor(instance, typed);
    const url = env.file ?? undefined;

    await shown(chosen ? { step: PenpotStep.File, instance, url, keyFrom: chosen.from } : { step: PenpotStep.Key, instance, url });
  }

  async function key(instance: string, text: string): Promise<void> {
    const base = penpotInstanceOf(instance);
    if (!base || !text.trim()) {
      await shown({ step: PenpotStep.Key, instance, error: BAD_INSTANCE_TEXT });
      return;
    }

    typed = { instance: base, key: text.trim() };
    if (pending) {
      await read(pending);
      return;
    }

    await shown({ step: PenpotStep.File, instance: base, keyFrom: KeySource.Typed });
  }

  async function read(file: string, consent?: EnvConsent): Promise<void> {
    const link = penpotLinkOf(file);
    if (!link) {
      await shown({ step: PenpotStep.File, error: BAD_LINK_TEXT });
      return;
    }

    const chosen = await credentials.keyFor(link.base, typed);
    if (!chosen) {
      pending = file;
      await shown({ step: PenpotStep.Key, instance: link.base });
      return;
    }

    pending = null;
    const release = credentials.release(link.base, chosen);
    if (release === Release.Insecure) {
      await shown({ step: PenpotStep.File, instance: link.base, keyFrom: chosen.from, error: INSECURE_TEXT });
      return;
    }
    if (release === Release.NeedsConfirm && consent !== EnvConsent.Granted) {
      await shown({ step: PenpotStep.File, instance: link.base, keyFrom: chosen.from, envFor: link.base });
      return;
    }
    if (release === Release.NeedsConfirm) {
      credentials.confirm(link.base);
    }

    await fileOf(link, chosen);
  }

  async function fileOf(link: PenpotLink, chosen: ChosenKey): Promise<void> {
    try {
      const file = await penpotFile(link, chosen.key);
      credentials.settled(link.base, chosen, Outcome.Read);
      opened = { link, file, boards: choicesOf(file, link.boardId) };
      await shownChoice();
    } catch (error) {
      const failure = error instanceof PenpotError ? error.failure : PenpotFailure.Unreachable;
      if (failure === PenpotFailure.Refused) {
        credentials.settled(link.base, chosen, Outcome.Refused);
        typed = null;
      }
      await shown({ step: STEP_OF_FAILURE[failure], instance: link.base, keyFrom: chosen.from, error: failureText[failure] });
    }
  }

  async function shownChoice(error?: string): Promise<void> {
    if (!opened) {
      await shown({ step: PenpotStep.File });
      return;
    }

    const { link, boards } = opened;
    const board = boards.some((each) => each.id === link.boardId) ? link.boardId : undefined;
    await shown({ step: PenpotStep.Choose, instance: link.base, boards, board, error });
  }

  async function tokens(): Promise<void> {
    if (!opened) {
      await shown({ step: PenpotStep.File });
      return;
    }

    const { tokens: found, leftOut } = tokensOfPenpot(opened.file);
    await shown({ step: PenpotStep.Diff, rows: await review.offer(found), note: leftOutNote(leftOut) });
  }

  async function board(boardId: string, at: string | null): Promise<void> {
    const scene = opened && penpotScene(opened.file, boardId);
    const name = opened?.boards.find((each) => each.id === boardId)?.name;
    if (!at || !scene || !name) {
      await shownChoice(at ? NO_BOARD_TEXT : NO_SELECTION_TEXT);
      return;
    }

    const out = await paste(at, scene);
    if (!out.ok) {
      await shownChoice(out.reason);
      return;
    }

    await shown({ step: PenpotStep.Inserted, inserted: name, note: boardNote(scene.leftOut) });
  }

  async function apply(keysOfRows: string[]): Promise<void> {
    const out = await review.apply(keysOfRows);
    if (out) {
      await shown({ step: 'applied' in out ? PenpotStep.Applied : PenpotStep.Diff, ...out });
    }
  }

  return { open, key, read, tokens, board, apply };
}
