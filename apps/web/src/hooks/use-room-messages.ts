"use client";

import { useEffect } from "react";
import { useMessagesStore } from "../stores/messages";
import { useRoomsStore } from "../stores/rooms";

export function useRoomMessages(roomId: string) {
  const known = useRoomsStore((state) => state.rooms[roomId] !== undefined);
  const loadHistory = useMessagesStore((state) => state.loadHistory);
  const room = useMessagesStore((state) => state.byRoom[roomId]);
  const status = room?.status;

  useEffect(() => {
    if (known && (status === undefined || status === "idle")) void loadHistory(roomId);
  }, [known, roomId, status, loadHistory]);

  return {
    items: room?.items ?? [],
    loading: known && (!room || room.status === "idle" || room.status === "loading"),
    error: room?.status === "error" ? room.error : null,
    retry: () => void loadHistory(roomId),
  };
}
