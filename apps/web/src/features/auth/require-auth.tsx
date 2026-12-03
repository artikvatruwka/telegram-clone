"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useConnectionStore } from "../../stores/connection";

export function RequireAuth({ children }: { children: ReactNode }) {
  const router = useRouter();
  const status = useConnectionStore((state) => state.transport);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  if (status === "unauthenticated") return null;

  return children;
}
