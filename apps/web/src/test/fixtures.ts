import type { MessageItem } from "../components/message-list/message-list";
import type { SidebarRoom } from "../components/sidebar/sidebar";

export const rooms: SidebarRoom[] = [
  {
    id: "r1",
    href: "/chat/r1",
    title: "Alice Johnson",
    preview: "Fixing now",
    time: "10:42",
    unread: 1,
    unreadLabel: "1 unread message",
  },
  {
    id: "r2",
    href: "/chat/r2",
    title: "Weekend plans",
    preview: "Pack warm clothes",
    time: "09:15",
    unread: 3,
    unreadLabel: "3 unread messages",
  },
  {
    id: "r3",
    href: "/chat/r3",
    title: "Chat Bot",
    preview: "Hi! I am the demo bot.",
    time: "Mon",
    unread: 0,
    unreadLabel: "",
  },
];

export const items: MessageItem[] = [
  {
    key: "m1",
    text: "Morning! Did you see the new design?",
    time: "09:00",
    own: false,
    senderName: "Alice",
    senderId: "0198a3b4-7c5d-7a11-8b2e-000000000001",
    avatarName: "Alice",
  },
  { key: "m2", text: "Not yet, send me the link", time: "09:01", own: true, status: "sent" },
  {
    key: "m3",
    text: "Here it is.\nLooks clean, right?",
    time: "09:02",
    own: false,
    senderName: "Alice",
    senderId: "0198a3b4-7c5d-7a11-8b2e-000000000001",
    avatarName: "Alice",
  },
  { key: "m4", text: "Yes, shipping it", time: "09:03", own: true, status: "pending" },
  { key: "m5", text: "<b>not bold</b> and stays text", time: "09:04", own: true, status: "failed" },
];

export const users = [
  { id: "0198a3b4-7c5d-7a11-8b2e-4f6a9c1d2e31", name: "Alice Johnson" },
  { id: "0198a3b4-7c5d-7a11-8b2e-4f6a9c1d2e32", name: "Bob Smith" },
  { id: "0198a3b4-7c5d-7a11-8b2e-4f6a9c1d2e33", name: "Carol Diaz" },
];
