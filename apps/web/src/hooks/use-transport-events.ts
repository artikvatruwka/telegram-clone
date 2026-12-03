"use client";

import { EPOCH_ISO } from "@chat/contracts";
import { useEffect } from "react";
import { useConnectionStore } from "../stores/connection";
import { useMessagesStore } from "../stores/messages";
import { useRoomsStore } from "../stores/rooms";
import { useUiStore } from "../stores/ui";
import { getTransport } from "../transport";

function catchUp(rooms: Array<{ roomId: string; lastMessageAt: string }>) {
  if (rooms.length === 0) return;
  getTransport()
    .syncRooms(rooms)
    .catch(() => {});
}

export function useTransportEvents() {
  useEffect(() => {
    const unsubscribe = getTransport().subscribe({
      onMessage: (message) => {
        useMessagesStore.getState().receive(message);
        useRoomsStore.getState().applyMessage(message);
        useUiStore.getState().clearTyping(message.roomId, message.senderId);
      },
      onTyping: ({ roomId, userId }) => useUiStore.getState().setTyping(roomId, userId, Date.now()),
      onRoomAdded: (room) => useRoomsStore.getState().upsertRoom(room),
      onConnection: (status) => {
        useConnectionStore.getState().setTransport(status);
        if (status === "online") {
          const { rooms } = useRoomsStore.getState();
          catchUp(
            Object.values(rooms).map((room) => ({
              roomId: room.id,
              lastMessageAt: room.lastMessageAt ?? EPOCH_ISO,
            })),
          );
        }
      },
    });

    function setOnline() {
      useConnectionStore.getState().setBrowserOnline(true);
    }
    function setOffline() {
      useConnectionStore.getState().setBrowserOnline(false);
    }
    useConnectionStore.getState().setBrowserOnline(navigator.onLine);
    globalThis.addEventListener("online", setOnline);
    globalThis.addEventListener("offline", setOffline);
    const prune = setInterval(() => useUiStore.getState().pruneTyping(Date.now()), 1000);

    return () => {
      unsubscribe();
      globalThis.removeEventListener("online", setOnline);
      globalThis.removeEventListener("offline", setOffline);
      clearInterval(prune);
    };
  }, []);
}
