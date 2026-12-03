"use client";

import { useMemo } from "react";
import type { SidebarRoom } from "../components/sidebar/sidebar";
import { formatTime, roomTitle } from "../lib/view";
import { unreadCount, useRoomsStore } from "../stores/rooms";
import { useNow } from "./use-now";

export function useRoomList(): Array<SidebarRoom & { favourite: boolean }> {
  const rooms = useRoomsStore((state) => state.rooms);
  const order = useRoomsStore((state) => state.order);
  const me = useRoomsStore((state) => state.me);
  const now = useNow();

  return useMemo(
    () =>
      order.flatMap((id) => {
        const room = rooms[id];
        if (!room) return [];
        const last = room.lastMessage;
        const unread = unreadCount(room);
        let preview = "No messages yet";
        if (last) {
          const sender = room.members.find((member) => member.id === last.senderId);
          if (last.senderId === me?.id) {
            preview = `You: ${last.text}`;
          } else if (room.kind === "group" && sender) {
            preview = `${sender.displayName}: ${last.text}`;
          } else {
            preview = last.text;
          }
        }
        return {
          favourite: room.isFavourite,
          id,
          href: `/chat/${id}`,
          title: roomTitle(room, me?.id, "Chat"),
          preview,
          time: last ? formatTime(last.createdAt, now) : "",
          unread,
          unreadLabel: unread > 0 ? `${unread} unread message${unread === 1 ? "" : "s"}` : "",
        };
      }),
    [order, rooms, me, now],
  );
}
