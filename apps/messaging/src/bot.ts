import type { Message } from "@chat/contracts";
import type { Db } from "@chat/db";
import { messagesRepo, roomsRepo } from "@chat/db";
import { randomUUID } from "node:crypto";
import { roomChannel } from "./channels";
import type { MessagingServer } from "./types";

const REPLY = "Got it. I am a demo bot, so that is all I can say.";

type BotOptions = {
  db: Db;
  io: MessagingServer;
  botId: string | undefined;
  delayMs: () => number;
};

export function createBot({ db, io, botId, delayMs }: BotOptions) {
  const timers = new Set<NodeJS.Timeout>();

  async function respond(trigger: Message, botUserId: string) {
    try {
      const { message } = await messagesRepo.send(db, {
        roomId: trigger.roomId,
        senderId: botUserId,
        clientMsgId: randomUUID(),
        text: REPLY,
      });
      io.to(roomChannel(message.roomId)).emit("message:new", message);
    } catch (error) {
      console.error("bot reply failed", error);
    }
  }

  return {
    async maybeReply(trigger: Message): Promise<void> {
      // Skip when the bot is disabled, and never let the bot answer its own reply.
      if (botId === undefined || trigger.senderId === botId) return;
      try {
        if (!(await roomsRepo.isMember(db, trigger.roomId, botId))) return;
      } catch (error) {
        console.error("bot membership check failed", trigger.roomId, error);
        return;
      }
      io.to(roomChannel(trigger.roomId)).emit("typing", { roomId: trigger.roomId, userId: botId });
      const timer = setTimeout(() => {
        timers.delete(timer);
        void respond(trigger, botId);
      }, delayMs());
      timers.add(timer);
    },
    stop() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    },
  };
}

export type Bot = ReturnType<typeof createBot>;
