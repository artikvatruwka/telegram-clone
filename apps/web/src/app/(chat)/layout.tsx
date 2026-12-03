import { AppProviders } from "../../features/chat/app-providers";
import { ChatApp } from "../../features/chat/chat-app";

export default function ChatLayout() {
  return (
    <AppProviders>
      <ChatApp />
    </AppProviders>
  );
}
