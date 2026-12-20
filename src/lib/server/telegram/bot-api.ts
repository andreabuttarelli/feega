export type Button = { text: string; data: string };

export type Keyboard = Button[][];

export interface BotApi {
  send(chat: number, text: string, keyboard?: Keyboard): Promise<number>;
  edit(chat: number, messageId: number, text: string, keyboard?: Keyboard): Promise<void>;
  answer(callbackId: string, text?: string): Promise<void>;
}

export type Fetcher = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ json: () => Promise<any> }>;

const API_ORIGIN = 'https://api.telegram.org';
const NOT_MODIFIED = 'message is not modified';

export class TelegramError extends Error {
  constructor(readonly method: string, readonly code: number, description: string, readonly retryAfterS: number | null) {
    super(`telegram ${method}: ${description}`);
  }
}

const markup = (keyboard?: Keyboard) => (keyboard ? { reply_markup: { inline_keyboard: keyboard.map((row) => row.map(({ text, data }) => ({ text, callback_data: data }))) } } : {});

export function telegramApi(token: string, fetcher: Fetcher = fetch as unknown as Fetcher): BotApi {
  async function call(method: string, payload: Record<string, unknown>): Promise<any> {
    const reply = await fetcher(`${API_ORIGIN}/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    const body = await reply.json();
    if (!body.ok) {
      throw new TelegramError(method, body.error_code, body.description, body.parameters?.retry_after ?? null);
    }

    return body.result;
  }

  return {
    send: async (chat, text, keyboard) => (await call('sendMessage', { chat_id: chat, text, ...markup(keyboard) })).message_id,
    edit: async (chat, messageId, text, keyboard) => {
      await call('editMessageText', { chat_id: chat, message_id: messageId, text, ...markup(keyboard) }).catch((error: unknown) => {
        if (!(error instanceof TelegramError) || !error.message.includes(NOT_MODIFIED)) {
          throw error;
        }
      });
    },
    answer: async (callbackId, text) => {
      await call('answerCallbackQuery', { callback_query_id: callbackId, ...(text && { text }) });
    }
  };
}
