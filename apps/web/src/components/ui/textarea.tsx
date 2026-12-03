import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "max-h-40 min-h-11 w-full resize-none rounded-2xl border border-border bg-background px-4 py-2.5 text-base leading-6 md:text-sm [field-sizing:content] placeholder:text-muted-foreground placeholder-shown:py-0 placeholder-shown:leading-[2.75rem] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
