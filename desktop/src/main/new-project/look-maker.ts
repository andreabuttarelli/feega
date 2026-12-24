import { CLEAN_SLOT, FailReason, RequestKind, SampleShape, type AgentCard, type Look, type LookMaker, type LookRequest, type MakerEvent } from '../../../../packages/home-ui/src/new-project/model';
import { shaped } from '../../../../packages/home-ui/src/new-project/shapes';
import { differ } from '../../../../packages/home-ui/src/new-project/slots';
import { AgentFailure, type AgentTurn } from './agent-turn';
import { lookFrom } from './look-schema';
import { changePrompt, makePrompt } from './look-prompts';
import { asksForPurple, usesPurple } from './purple';

export type MakerDeps = { turn: AgentTurn; clean: (request: LookRequest) => Look };

type Emit = (event: MakerEvent) => void;

const ROLES: Record<number, string> = { 0: 'Clean', 1: 'Colour', 2: 'Type' };

const DOING_MAKE = 'Drawing a look';

const DOING_CHANGE = 'Changing the look';

const SINGLE_STEP = 1;

const ANSWERS_TRIED = 2;

const cardOf = (slot: number, doing: string): AgentCard => ({ role: ROLES[slot] ?? ROLES[CLEAN_SLOT], doing, step: SINGLE_STEP, steps: SINGLE_STEP });

const reasonOf = (error: unknown) => (error instanceof AgentFailure ? error.reason : FailReason.AgentGone);

const sampled = (look: Look, request: LookRequest): Look => shaped({ ...look, shape: request.kind === RequestKind.Dashboard ? SampleShape.Dashboard : SampleShape.Page }, request.kind);

export const lookMaker = ({ turn, clean }: MakerDeps): LookMaker => {
  const answered = async (prompt: string, slot: number, round: number, signal: AbortSignal, request: LookRequest): Promise<Look | null> => {
    const result = lookFrom(await turn(prompt, signal), slot, round);
    const unwanted = result.ok && usesPurple(result.look) && !asksForPurple(request.text);

    return result.ok && !unwanted ? sampled(result.look, request) : null;
  };

  const ask = async (prompt: string, slot: number, round: number, signal: AbortSignal, request: LookRequest): Promise<{ look: Look } | { reason: FailReason }> => {
    try {
      for (let tried = 0; tried < ANSWERS_TRIED; tried++) {
        const look = await answered(prompt, slot, round, signal, request);
        if (look) {
          return { look };
        }
      }

      return { reason: FailReason.Unreadable };
    } catch (error) {
      return { reason: reasonOf(error) };
    }
  };

  const settle = (slot: number, outcome: { look: Look } | { reason: FailReason }, request: LookRequest, emit: Emit, taken: Look[]) => {
    if ('look' in outcome && (slot === CLEAN_SLOT || differ([...taken, outcome.look]))) {
      taken.push(outcome.look);
      emit({ kind: 'ready', slot, look: outcome.look });

      return;
    }
    const reason = 'reason' in outcome ? outcome.reason : FailReason.Unreadable;
    if (slot === CLEAN_SLOT && reason !== FailReason.Cancelled) {
      emit({ kind: 'ready', slot, look: clean(request) });

      return;
    }
    emit({ kind: 'failed', slot, reason });
  };

  return {
    make: async (request, round, slots, emit, signal) => {
      const taken: Look[] = [];

      await Promise.all(
        slots.map(async (slot) => {
          emit({ kind: 'working', slot, agent: cardOf(slot, DOING_MAKE) });
          settle(slot, await ask(makePrompt(request, slot, round), slot, round, signal, request), request, emit, taken);
        })
      );
    },
    change: async (look, words, slot, emit, signal) => {
      emit({ kind: 'working', slot, agent: cardOf(slot, DOING_CHANGE) });
      const outcome = await ask(changePrompt(look, words), slot, 0, signal, { text: `${look.headline} ${words}`, kind: RequestKind.Site });

      if ('look' in outcome) {
        emit({ kind: 'ready', slot, look: { ...outcome.look, composition: look.composition, shape: look.shape, dash: look.dash, items: look.shape === SampleShape.Page ? outcome.look.items : look.items } });

        return;
      }
      emit({ kind: 'failed', slot, reason: outcome.reason });
    }
  };
};
