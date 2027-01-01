import { z } from 'zod';
import { MAX_PICTURES } from './picture';
import { AGENT_NAME_MAX, MACHINE_CHAT_MAX, MOVED_MIDS_MAX, PUT_TURNS_MAX, TURN_MID_MAX, TURN_TEXT_MAX, type TurnRole } from './ports';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

const turnSchema = z
  .object({
    mid: z.string().trim().min(1).max(TURN_MID_MAX),
    role: z.enum(['user', 'assistant']),
    text: z.string().max(TURN_TEXT_MAX),
    pictures: z.array(z.string().regex(UUID_PATTERN)).max(MAX_PICTURES).optional()
  })
  .strict()
  .refine((turn) => turn.role === 'user' || (turn.pictures ?? []).length === 0)
  .refine((turn) => new Set(turn.pictures ?? []).size === (turn.pictures ?? []).length);

const putSchema = z.object({
  project: z.string().regex(UUID_PATTERN),
  agentName: optionalText(AGENT_NAME_MAX).optional(),
  machineChat: optionalText(MACHINE_CHAT_MAX).optional(),
  turns: z.array(turnSchema).min(1).max(PUT_TURNS_MAX)
});

const movedSchema = z.object({
  machineChat: z.string().trim().min(1).max(MACHINE_CHAT_MAX),
  mids: z.array(z.string().trim().min(1).max(TURN_MID_MAX)).min(1).max(MOVED_MIDS_MAX)
});

export type PutInput = {
  project: string;
  agentName?: string | null;
  machineChat?: string | null;
  turns: { mid: string; role: TurnRole; text: string; pictures?: string[] }[];
};

export type MovedInput = {
  machineChat: string;
  mids: string[];
};

export const isUuid = (value: string): boolean => UUID_PATTERN.test(value);

export function parsePut(body: unknown): PutInput | null {
  const parsed = putSchema.safeParse(body);
  if (!parsed.success) {
    return null;
  }

  return parsed.data;
}

export function parseMoved(body: unknown): MovedInput | null {
  const parsed = movedSchema.safeParse(body);
  if (!parsed.success) {
    return null;
  }

  return parsed.data;
}
