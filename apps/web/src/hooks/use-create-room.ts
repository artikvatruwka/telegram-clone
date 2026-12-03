"use client";

import type { CreateRoomRequest } from "@chat/contracts";
import { useCallback, useState } from "react";
import { useRoomsStore } from "../stores/rooms";
import { getTransport } from "../transport";

export function useCreateRoom(onCreated: (roomId: string) => void) {
  const [isPending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const run = useCallback(
    async (request: CreateRoomRequest) => {
      setPending(true);
      setError(null);
      try {
        const { room } = await getTransport().createRoom(request);
        useRoomsStore.getState().upsertRoom(room);
        onCreated(room.id);
      } catch (reason) {
        setError(reason);
      } finally {
        setPending(false);
      }
    },
    [onCreated],
  );

  return { mutate: (request: CreateRoomRequest) => void run(request), isPending, error };
}
