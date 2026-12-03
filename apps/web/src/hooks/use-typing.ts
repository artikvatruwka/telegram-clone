"use client";

import { useCallback, useRef } from "react";
import { useRoomsStore } from "../stores/rooms";
import { useUiStore } from "../stores/ui";
import { getTransport } from "../transport";

const SEND_EVERY_MS = 2000;

export function useTypingNames(roomId: string): string[] {
  const typing = useUiStore((state) => state.typing[roomId]);
  const users = useRoomsStore((state) => state.rooms[roomId]?.members);
  const ids = typing ? Object.keys(typing) : [];
  return ids.flatMap((id) => users?.find((user) => user.id === id)?.displayName ?? []);
}

export function useSendTyping(roomId: string) {
  const last = useRef(0);
  return useCallback(() => {
    const now = Date.now();
    if (now - last.current < SEND_EVERY_MS) return;
    last.current = now;
    getTransport().sendTyping(roomId);
  }, [roomId]);
}
