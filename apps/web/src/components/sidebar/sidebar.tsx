import { memo, type ComponentType, type MouseEvent, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Avatar } from "../ui/avatar";
import { DefaultLink, type LinkProps } from "../ui/link";
import { Skeleton } from "../ui/skeleton";

export type SidebarRoom = {
  id: string;
  href: string;
  title: string;
  preview: string;
  time: string;
  unread: number;

  unreadLabel: string;
};

type SidebarProps = {
  rooms: SidebarRoom[];
  activeId?: string | undefined;
  loading?: boolean;
  label: string;
  emptyText: string;
  onSelect?: (roomId: string) => void;
  linkAs?: ComponentType<LinkProps>;
};

const ChatListItem = memo(
  ({
    room,
    active,
    onSelect,
    Link,
  }: {
    room: SidebarRoom;
    active: boolean;
    onSelect?: ((roomId: string) => void) | undefined;
    Link: ComponentType<LinkProps>;
  }) => {
    function handleClick(event: MouseEvent<HTMLAnchorElement>) {
      if (
        !onSelect ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      event.preventDefault();
      onSelect(room.id);
    }

    return (
      <li>
        <Link
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 px-3 py-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
            active ? "bg-primary text-primary-foreground" : "hover:bg-muted",
          )}
          href={room.href}
          onClick={onSelect ? handleClick : undefined}
        >
          <Avatar name={room.title} seed={room.id} />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="truncate font-medium">{room.title}</span>
              <span
                className={cn("shrink-0 text-xs", active ? "opacity-90" : "text-muted-foreground")}
              >
                {room.time}
              </span>
            </span>
            <span className="flex items-center justify-between gap-2">
              <span
                className={cn("truncate text-sm", active ? "opacity-90" : "text-muted-foreground")}
              >
                {room.preview}
              </span>
              {room.unread > 0 ? (
                <span
                  className={cn(
                    "min-w-6 shrink-0 rounded-full px-2 py-0.5 text-center text-xs font-semibold",
                    active
                      ? "bg-primary-foreground text-primary"
                      : "bg-primary text-primary-foreground",
                  )}
                >
                  <span aria-hidden="true">{room.unread}</span>
                  <span className="sr-only">{room.unreadLabel}</span>
                </span>
              ) : null}
            </span>
          </span>
        </Link>
      </li>
    );
  },
);

ChatListItem.displayName = "ChatListItem";

export function Sidebar({
  rooms,
  activeId,
  loading = false,
  label,
  emptyText,
  onSelect,
  linkAs = DefaultLink,
}: SidebarProps) {
  let body: ReactNode;
  if (loading) {
    body = (
      <ul aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <li key={i} className="flex items-center gap-3 px-3 py-2">
            <Skeleton className="size-12 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="rounded-md h-4 w-2/3" />
              <Skeleton className="rounded-md h-3 w-full" />
            </div>
          </li>
        ))}
      </ul>
    );
  } else if (rooms.length === 0) {
    body = <p className="p-6 text-center text-sm text-muted-foreground">{emptyText}</p>;
  } else {
    body = (
      <ul>
        {rooms.map((room) => (
          <ChatListItem
            key={room.id}
            active={room.id === activeId}
            Link={linkAs}
            room={room}
            onSelect={onSelect}
          />
        ))}
      </ul>
    );
  }

  return (
    <div className="flex h-full flex-col bg-background">
      <nav aria-busy={loading} aria-label={label} className="min-h-0 flex-1 overflow-y-auto">
        {body}
      </nav>
    </div>
  );
}
