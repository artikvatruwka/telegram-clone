import type { Room } from "@chat/contracts";
import type { MessageItem } from "../components/message-list/message-list";

export function roomTitle(room: Room, meId: string | undefined, fallback: string): string {
  if (room.kind === "group") return room.title ?? room.members.map((m) => m.displayName).join(", ");
  const other = room.members.find((member) => member.id !== meId);
  return other?.displayName ?? fallback;
}

export function memberNames(room: Room, meId: string | undefined): string {
  return room.members
    .filter((member) => member.id !== meId)
    .map((member) => member.displayName)
    .join(", ");
}

const timeFormat = new Intl.DateTimeFormat("en", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const weekdayFormat = new Intl.DateTimeFormat("en", { weekday: "short" });
const dateFormat = new Intl.DateTimeFormat("en", { day: "numeric", month: "short" });

const DAY = 24 * 60 * 60 * 1000;

export function formatTime(iso: string, now: number): string {
  const date = new Date(iso);
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  if (date.getTime() >= startOfToday) return timeFormat.format(date);
  if (date.getTime() >= startOfToday - 6 * DAY) return weekdayFormat.format(date);
  return dateFormat.format(date);
}

type MessageSource = {
  key: string;
  senderId: string;
  text: string;
  createdAt: string;
  status: NonNullable<MessageItem["status"]>;
};

export function toMessageItems(
  items: readonly MessageSource[],
  room: Room | undefined,
  meId: string | undefined,
  now: number,
  unknownSender: string,
): MessageItem[] {
  return items.map((item, index) => {
    const own = item.senderId === meId;
    const inGroup = room?.kind === "group" && !own;
    const startsRun = items[index - 1]?.senderId !== item.senderId;
    const endsRun = items[index + 1]?.senderId !== item.senderId;
    const sender = room?.members.find((member) => member.id === item.senderId);
    return {
      key: item.key,
      text: item.text,
      time: formatTime(item.createdAt, now),
      own,
      status: own ? item.status : undefined,
      indent: inGroup,
      senderId: inGroup && endsRun ? item.senderId : undefined,
      senderName: inGroup && startsRun ? (sender?.displayName ?? unknownSender) : undefined,
      avatarName: inGroup ? (sender?.displayName ?? unknownSender) : undefined,
      tight: !endsRun,
    };
  });
}
