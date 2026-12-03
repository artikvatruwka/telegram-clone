"use client";

import { useCallback } from "react";
import { useMessagesStore } from "../stores/messages";

export function useLoadOlder(roomId: string) {
  const hasMore = useMessagesStore((state) => state.byRoom[roomId]?.hasMore ?? false);
  const loading = useMessagesStore((state) => state.byRoom[roomId]?.olderLoading ?? false);
  const failed = useMessagesStore((state) => Boolean(state.byRoom[roomId]?.olderError));
  const loadHistory = useMessagesStore((state) => state.loadHistory);

  const loadOlder = useCallback(() => {
    const oldest = useMessagesStore
      .getState()
      .byRoom[roomId]?.items.find((item) => item.id !== undefined)?.createdAt;
    if (oldest !== undefined) void loadHistory(roomId, oldest);
  }, [roomId, loadHistory]);

  return { hasMore, loading, failed, loadOlder };
}
