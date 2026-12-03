"use client";

import { useEffect } from "react";
import { useRoomsStore } from "../stores/rooms";

export function useBootstrap() {
  const status = useRoomsStore((state) => state.status);
  const error = useRoomsStore((state) => state.error);
  const bootstrap = useRoomsStore((state) => state.bootstrap);

  useEffect(() => {
    if (status === "idle") void bootstrap();
  }, [status, bootstrap]);

  return {
    loading: status === "idle" || status === "loading",
    error,
    retry: () => void bootstrap(),
  };
}
