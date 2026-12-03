"use client";

import { useEffect } from "react";
import { useRoomsStore } from "../stores/rooms";
import { getTransport } from "../transport";

export function useMarkRead(roomId: string) {
  const lastMessageAt = useRoomsStore((state) => state.rooms[roomId]?.lastMessageAt ?? null);
  const lastReadAt = useRoomsStore((state) => state.rooms[roomId]?.lastReadAt ?? null);

  useEffect(() => {
    if (lastMessageAt === null) return;
    if (lastReadAt !== null && Date.parse(lastReadAt) >= Date.parse(lastMessageAt)) return;
    const { rooms, me, markRead } = useRoomsStore.getState();
    markRead(roomId, lastMessageAt);
    if (rooms[roomId]?.lastMessage?.senderId === me?.id) return;
    void getTransport()
      .markRead(roomId, lastMessageAt)
      .catch(() => {});
  }, [roomId, lastMessageAt, lastReadAt]);
}
