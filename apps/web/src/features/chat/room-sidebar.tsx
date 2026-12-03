"use client";

import { signOut } from "next-auth/react";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { ChatTabs } from "../../components/chat-tabs/chat-tabs";
import { CreateChatDialog } from "../../components/create-chat-dialog/create-chat-dialog";
import { Sidebar } from "../../components/sidebar/sidebar";
import { StatusBanner } from "../../components/status-banner/status-banner";
import { Button } from "../../components/ui/button";
import { LogOutIcon, PlusIcon } from "../../components/ui/icons";
import { useCreateRoom } from "../../hooks/use-create-room";
import { useRoomList } from "../../hooks/use-room-list";
import { errorText } from "../../lib/error-text";
import { useRoomsStore } from "../../stores/rooms";
import { useUiStore } from "../../stores/ui";
import { NextLink } from "./next-link";

function useSelectRoom() {
  const router = useRouter();
  return useCallback(
    (roomId: string) => {
      useUiStore.getState().setPendingRoomId(roomId);
      router.push(`/chat/${roomId}`, { scroll: false });
    },
    [router],
  );
}

function RoomList({ favourites }: { favourites?: boolean }) {
  const { id } = useParams<{ id?: string }>();
  const pendingRoomId = useUiStore((state) => state.pendingRoomId);
  const loading = useRoomsStore((state) => state.status === "idle" || state.status === "loading");
  const selectRoom = useSelectRoom();
  const items = useRoomList();
  return (
    <Sidebar
      activeId={pendingRoomId ?? id}
      emptyText={
        favourites === true
          ? "No favourites yet. Open a chat and tap the star."
          : "No chats yet. Start one with the plus button."
      }
      label="Chats"
      linkAs={NextLink}
      loading={loading}
      rooms={favourites === true ? items.filter((item) => item.favourite) : items}
      onSelect={selectRoom}
    />
  );
}

const panels = { all: () => <RoomList />, favourites: () => <RoomList favourites /> };

export function RoomSidebar() {
  const loading = useRoomsStore((state) => state.status === "idle" || state.status === "loading");
  const error = useRoomsStore((state) => state.error);
  const bootstrap = useRoomsStore((state) => state.bootstrap);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "favourites">("all");
  const users = useRoomsStore((state) => state.users);
  const selectRoom = useSelectRoom();

  const create = useCreateRoom((roomId) => {
    setDialogOpen(false);
    selectRoom(roomId);
  });

  return (
    <>
      <div className="flex h-full flex-col bg-background">
        <div className="flex items-center justify-between gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
          <h1 className="text-xl font-semibold">Chats</h1>
          <div className="flex items-center">
            <Button
              disabled={loading || Boolean(error)}
              size="icon"
              variant="ghost"
              onClick={() => setDialogOpen(true)}
            >
              <PlusIcon className="size-6" />
              <span className="sr-only">New chat</span>
            </Button>
            <Button
              size="icon"
              variant="ghost"
              onClick={() => void signOut({ callbackUrl: "/login" })}
            >
              <LogOutIcon className="size-6" />
              <span className="sr-only">Sign out</span>
            </Button>
          </div>
        </div>
        {Boolean(error) ? (
          <div className="pb-2">
            <StatusBanner
              action={{ label: "Try again", onClick: () => void bootstrap() }}
              detail={errorText(error)}
              message="Could not load your chats"
              tone="error"
            />
          </div>
        ) : null}
        <ChatTabs
          label="Chat filter"
          panels={panels}
          tabs={[
            { id: "all", label: "All" },
            { id: "favourites", label: "Favourites" },
          ]}
          value={tab}
          onValueChange={setTab}
        />
      </div>
      <CreateChatDialog
        errorText={Boolean(create.error) ? errorText(create.error) : undefined}
        open={dialogOpen}
        pending={create.isPending}
        users={users.map((user) => ({ id: user.id, name: user.displayName }))}
        onCreate={(request) => create.mutate(request)}
        onOpenChange={setDialogOpen}
      />
    </>
  );
}
