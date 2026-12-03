import { cn, hasText } from "../../lib/utils";
import { Button } from "../ui/button";
import { AlertTriangleIcon, LoaderIcon, WifiOffIcon } from "../ui/icons";

type StatusBannerProps = {
  tone: "offline" | "connecting" | "error";
  message: string;

  detail?: string;
  action?: { label: string; onClick: () => void };
};

const icons = { offline: WifiOffIcon, connecting: LoaderIcon, error: AlertTriangleIcon } as const;

export function StatusBanner({ tone, message, detail, action }: StatusBannerProps) {
  const Icon = icons[tone];
  return (
    <div
      className={cn(
        "mx-2 flex items-center gap-3 rounded-2xl px-4 py-2 text-sm font-medium shadow-sm sm:mx-auto sm:w-fit sm:rounded-full sm:px-5",
        tone === "error"
          ? "bg-danger-notice text-danger-notice-foreground"
          : "bg-notice text-notice-foreground",
      )}
      role={tone === "error" ? "alert" : "status"}
    >
      <Icon
        aria-hidden="true"
        className={cn("size-5 shrink-0", tone === "connecting" && "animate-spin")}
      />
      <span>
        {message}
        {hasText(detail) ? <span className="ml-2 font-normal">{detail}</span> : null}
      </span>
      {action ? (
        <Button size="sm" variant="outline" onClick={action.onClick}>
          {action.label}
        </Button>
      ) : null}
    </div>
  );
}
