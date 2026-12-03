"use client";

import { AppError } from "@chat/contracts";
import { useMemo } from "react";
import { ChatHeader } from "../../components/chat-shell/chat-shell";
import { Composer } from "../../components/composer/composer";
import { MessageList } from "../../components/message-list/message-list";
import { StatusBanner } from "../../components/status-banner/status-banner";
import { Button } from "../../components/ui/button";
import { StarIcon } from "../../components/ui/icons";
import { useLoadOlder } from "../../hooks/use-load-older";
import { useMarkRead } from "../../hooks/use-mark-read";
import { useNow } from "../../hooks/use-now";
import { useRoomMessages } from "../../hooks/use-room-messages";
import { useSendMessage } from "../../hooks/use-send-message";
import { useSendTyping, useTypingNames } from "../../hooks/use-typing";
import { useToggleFavourite } from "../../hooks/use-toggle-favourite";
import { errorText } from "../../lib/error-text";
import { memberNames, roomTitle, toMessageItems } from "../../lib/view";
import { selectConnection, useConnectionStore } from "../../stores/connection";
import { useRoomsStore } from "../../stores/rooms";
import { useUiStore } from "../../stores/ui";
import { NextLink } from "./next-link";

function typingText(names: string[]): string {
  return names.length === 1 ? `${names[0]} is typing…` : `${names.join(", ")} are typing…`;
}

export function ChatView({ roomId }: { roomId: string }) {
  const room = useRoomsStore((state) => state.rooms[roomId]);
  const roomsLoaded = useRoomsStore((state) => state.loaded);
  const me = useRoomsStore((state) => state.me);
  const connection = useConnectionStore(selectConnection);
  const draft = useUiStore((state) => state.drafts[roomId] ?? "");
  const setDraft = useUiStore((state) => state.setDraft);
  const { items, loading, error, retry } = useRoomMessages(roomId);
  const { send, retry: retryMessage } = useSendMessage(roomId);
  const older = useLoadOlder(roomId);
  const favourite = useToggleFavourite(roomId);
  const typingNames = useTypingNames(roomId);
  const sendTyping = useSendTyping(roomId);
  const now = useNow();
  useMarkRead(roomId);

  const listItems = useMemo(
    () => toMessageItems(items, room, me?.id, now, "Someone"),
    [items, room, me, now],
  );

  const missing = roomsLoaded && !room;
  const title = room ? roomTitle(room, me?.id, "Chat") : "Chat";
  const subtitle = room?.kind === "group" ? memberNames(room, me?.id) : undefined;

  return (
    <>
      <ChatHeader
        action={
          room ? (
            <Button
              aria-pressed={favourite.isFavourite}
              size="icon"
              variant="ghost"
              onClick={favourite.toggle}
            >
              <StarIcon className="size-6" filled={favourite.isFavourite} />
              <span className="sr-only">
                {favourite.isFavourite ? "Remove from favourites" : "Add to favourites"}
              </span>
            </Button>
          ) : null
        }
        backHref="/"
        linkAs={NextLink}
        subtitle={subtitle}
        title={title}
      />
      <div className="min-h-0 flex-1">
        {missing ? (
          <div className="flex h-full items-center">
            <StatusBanner message={errorText(new AppError("NOT_FOUND"))} tone="error" />
          </div>
        ) : (
          <MessageList
            hasOlder={older.hasMore}
            items={listItems}
            loading={loading || !roomsLoaded}
            loadingOlder={older.loading}
            olderError={older.failed}
            typingText={typingNames.length > 0 ? typingText(typingNames) : undefined}
            onLoadOlder={() => older.loadOlder()}
            onRetry={retryMessage}
          />
        )}
      </div>
      {Boolean(error) ? (
        <StatusBanner
          action={{ label: "Try again", onClick: retry }}
          detail={errorText(error)}
          message="Could not load this chat"
          tone="error"
        />
      ) : null}
      {connection === "offline" || connection === "connecting" ? (
        <StatusBanner
          message={connection === "offline" ? "You are offline" : "Connecting…"}
          tone={connection}
        />
      ) : null}
      <Composer
        disabled={missing}
        value={draft}
        onChange={(value) => setDraft(roomId, value)}
        onSend={send}
        onTyping={sendTyping}
      />
    </>
  );
}
