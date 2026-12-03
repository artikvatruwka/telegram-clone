"use client";

import { StatusBanner } from "../components/status-banner/status-banner";
import { hasText } from "../lib/utils";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex h-dvh items-center justify-center">
      <StatusBanner
        message="This page crashed."
        tone="error"
        {...(hasText(error.digest) ? { detail: `Error ID: ${error.digest}` } : {})}
        action={{ label: "Try again", onClick: reset }}
      />
    </main>
  );
}
