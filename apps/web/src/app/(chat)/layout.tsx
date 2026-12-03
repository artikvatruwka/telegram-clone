import { redirect } from "next/navigation";
import { auth } from "../../auth/options";
import { RequireAuth } from "../../features/auth/require-auth";
import { AppProviders } from "../../features/chat/app-providers";
import { ChatApp } from "../../features/chat/chat-app";

export default async function ChatLayout() {
  const session = await auth();
  if (session === null) redirect("/login");

  return (
    <AppProviders>
      <RequireAuth>
        <ChatApp />
      </RequireAuth>
    </AppProviders>
  );
}
