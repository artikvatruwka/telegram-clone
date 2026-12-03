"use client";

import { useCallback } from "react";
import { useRoomsStore } from "../stores/rooms";
import { getTransport } from "../transport";

export function useToggleFavourite(roomId: string) {
  const isFavourite = useRoomsStore((state) => state.rooms[roomId]?.isFavourite ?? false);

  const toggle = useCallback(() => {
    const rooms = useRoomsStore.getState();
    const current = rooms.rooms[roomId]?.isFavourite ?? false;
    rooms.setFavourite(roomId, !current);
    getTransport()
      .setFavourite(roomId, !current)
      .catch(() => useRoomsStore.getState().setFavourite(roomId, current));
  }, [roomId]);

  return { isFavourite, toggle };
}
