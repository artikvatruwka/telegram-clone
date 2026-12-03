"use client";

import type { ReactNode } from "react";
import { useTransportEvents } from "../../hooks/use-transport-events";

function Events({ children }: { children: ReactNode }) {
  useTransportEvents();
  return children;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return <Events>{children}</Events>;
}
