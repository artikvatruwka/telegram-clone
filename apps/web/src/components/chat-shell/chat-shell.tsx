import type { ReactNode } from "react";
import { cn, hasText } from "../../lib/utils";
import { ArrowLeftIcon } from "../ui/icons";
import { DefaultLink, type LinkProps } from "../ui/link";

type ChatShellProps = {
  sidebar: ReactNode;

  hasActive: boolean;

  children?: ReactNode;
};

export function ChatShell({ sidebar, hasActive, children }: ChatShellProps) {
  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background">
      <aside
        className={cn(
          "w-full shrink-0 flex-col border-border md:flex md:w-80 md:border-r lg:w-96",
          hasActive ? "hidden" : "flex",
        )}
      >
        {sidebar}
      </aside>
      <main
        className={cn("min-w-0 flex-1 flex-col bg-chat md:flex", hasActive ? "flex" : "hidden")}
      >
        {hasActive ? (
          children
        ) : (
          <p className="m-auto rounded-full bg-background/80 px-4 py-2 text-sm text-muted-foreground">
            Select a chat to start messaging
          </p>
        )}
      </main>
    </div>
  );
}

type ChatHeaderProps = {
  title: string;
  subtitle?: string | undefined;
  backHref: string;
  linkAs?: React.ComponentType<LinkProps>;
  action?: React.ReactNode;
};

export function ChatHeader({
  title,
  subtitle,
  backHref,
  linkAs = DefaultLink,
  action,
}: ChatHeaderProps) {
  const Link = linkAs;
  return (
    <header className="flex items-center gap-1 border-b border-border bg-background px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
      <Link
        className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring md:hidden"
        href={backHref}
      >
        <ArrowLeftIcon className="size-6" />
        <span className="sr-only">Back to chats</span>
      </Link>
      <div className="min-w-0 flex-1 px-2">
        <h1 className="truncate text-base font-semibold">{title}</h1>
        {hasText(subtitle) ? (
          <p className="truncate text-sm text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      {action}
    </header>
  );
}
