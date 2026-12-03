"use client";

import { useCallback } from "react";
import { useMessagesStore } from "../stores/messages";
import { useRoomsStore } from "../stores/rooms";
import { getTransport } from "../transport";

async function deliver(roomId: string, key: string, text: string) {
  const messages = useMessagesStore.getState();
  try {
    const ack = await getTransport().sendMessage({ roomId, text, clientMsgId: key });
    messages.confirm(roomId, ack);
  } catch {
    messages.setStatus(roomId, key, "failed");
  }
}

export function useSendMessage(roomId: string) {
  const send = useCallback(
    (text: string) => {
      const { me } = useRoomsStore.getState();
      if (!me) return;
      const key = crypto.randomUUID();
      useMessagesStore.getState().addPending(roomId, {
        key,
        senderId: me.id,
        text,
        createdAt: new Date().toISOString(),
        status: "pending",
      });
      void deliver(roomId, key, text);
    },
    [roomId],
  );

  const retry = useCallback(
    (key: string) => {
      const item = useMessagesStore.getState().byRoom[roomId]?.items.find((m) => m.key === key);
      if (item?.status !== "failed") return;
      useMessagesStore.getState().setStatus(roomId, key, "pending");
      void deliver(roomId, key, item.text);
    },
    [roomId],
  );

  return { send, retry };
}
