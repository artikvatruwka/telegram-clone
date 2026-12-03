"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { ChatShell } from "../../components/chat-shell/chat-shell";
import { useBootstrap } from "../../hooks/use-bootstrap";
import { useConnectionStore } from "../../stores/connection";
import { useUiStore } from "../../stores/ui";
import { ChatView } from "./chat-view";
import { MockControls } from "./mock-controls";
import { RoomSidebar } from "./room-sidebar";

function subscribe() {
  return () => {};
}
function getClientSnapshot() {
  return true;
}
function getServerSnapshot() {
  return false;
}

function ChatLoading() {
  return (
    <div className="flex h-full items-center justify-center">
      <p className="text-sm text-muted-foreground">Loading chat…</p>
    </div>
  );
}

export function ChatApp() {
  const { id } = useParams<{ id?: string }>();
  const router = useRouter();
  const status = useConnectionStore((state) => state.transport);
  const pendingRoomId = useUiStore((state) => state.pendingRoomId);
  useBootstrap();
  const setPendingRoomId = useUiStore((state) => state.setPendingRoomId);
  const mounted = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);

  useEffect(() => {
    if (pendingRoomId !== null && id === pendingRoomId) setPendingRoomId(null);
  }, [id, pendingRoomId, setPendingRoomId]);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  const roomId = pendingRoomId ?? id ?? null;
  const content = mounted && roomId !== null ? <ChatView roomId={roomId} /> : <ChatLoading />;

  return (
    <ChatShell
      hasActive={roomId !== null}
      sidebar={
        <div className="flex h-full flex-col">
          <div className="min-h-0 flex-1">
            <RoomSidebar />
          </div>
          {process.env.NEXT_PUBLIC_TRANSPORT === "live" ? null : <MockControls />}
        </div>
      }
    >
      {roomId === null ? null : content}
    </ChatShell>
  );
}
