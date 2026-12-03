"use client";

import type { Room } from "@chat/contracts";
import { useMemo } from "react";
import type { SidebarRoom } from "../components/sidebar/sidebar";
import { formatTime, roomTitle } from "../lib/view";
import { unreadCount, useRoomsStore } from "../stores/rooms";
import { useNow } from "./use-now";

function previewOf(room: Room, meId: string | undefined): string {
  const last = room.lastMessage;
  if (!last) return "No messages yet";
  if (last.senderId === meId) return `You: ${last.text}`;
  const sender = room.members.find((member) => member.id === last.senderId);
  if (room.kind === "group" && sender) return `${sender.displayName}: ${last.text}`;
  return last.text;
}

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
        const unread = unreadCount(room);
        return {
          favourite: room.isFavourite,
          id,
          href: `/chat/${id}`,
          title: roomTitle(room, me?.id, "Chat"),
          preview: previewOf(room, me?.id),
          time: room.lastMessage ? formatTime(room.lastMessage.createdAt, now) : "",
          unread,
          unreadLabel: unread > 0 ? `${unread} unread message${unread === 1 ? "" : "s"}` : "",
        };
      }),
    [order, rooms, me, now],
  );
}
