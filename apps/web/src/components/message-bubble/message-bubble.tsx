import type { ReactNode } from "react";
import { cn, hasText } from "../../lib/utils";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { AlertCircleIcon, CheckIcon, ClockIcon } from "../ui/icons";

type BubbleStatus = "pending" | "sent" | "failed";

export type BubbleProps = {
  text: string;
  time: string;
  own: boolean;
  status?: BubbleStatus;

  senderName?: string;
  senderId?: string;
  avatarName?: string;
  indent?: boolean;
  onRetry?: () => void;
};

const statusIcon = { pending: ClockIcon, sent: CheckIcon, failed: AlertCircleIcon } as const;
const statusText = { pending: "Sending", sent: "Sent", failed: "Not sent" } as const;

export function MessageBubble({
  text,
  time,
  own,
  status,
  senderName,
  senderId,
  avatarName,
  indent = false,
  onRetry,
}: BubbleProps) {
  const Icon = status ? statusIcon[status] : null;
  let side: ReactNode = null;
  if (hasText(senderId) && hasText(avatarName)) {
    side = <Avatar className="size-8 text-sm" name={avatarName} seed={senderId} />;
  } else if (indent) {
    side = <span aria-hidden="true" className="size-8 shrink-0" />;
  }
  return (
    <div className={cn("flex items-end gap-2", own ? "justify-end" : "justify-start")}>
      {side}
      <div
        className={cn(
          "max-w-[80%] md:max-w-[min(75%,32rem)] rounded-2xl px-3 py-2 shadow-sm",
          own
            ? "rounded-br-md bg-bubble-own text-bubble-own-foreground"
            : "rounded-bl-md bg-bubble-other text-bubble-other-foreground",
        )}
      >
        {hasText(senderName) ? <p className="text-sm font-semibold">{senderName}</p> : null}
        <p className="break-words whitespace-pre-wrap">{text}</p>
        <div
          className={cn(
            "mt-1 flex items-center justify-end gap-1 text-xs",
            own ? "text-bubble-own-muted" : "text-bubble-other-muted",
          )}
        >
          <span>{time}</span>
          {own && Icon && status ? (
            <>
              <Icon aria-hidden="true" className="size-3.5" />
              <span className="sr-only">{statusText[status]}</span>
            </>
          ) : null}
        </div>
        {status === "failed" ? (
          <div className="mt-1 flex items-center justify-end gap-2 text-sm font-medium text-bubble-danger">
            <span>Not sent</span>
            <Button size="sm" variant="outline" onClick={onRetry}>
              Retry
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
