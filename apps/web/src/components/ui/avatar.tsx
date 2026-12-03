import { cn } from "../../lib/utils";

function hue(seed: string): number {
  let h = 0;
  for (const ch of seed) h = (h * 31 + (ch.codePointAt(0) ?? 0)) % 360;
  return h;
}

export function Avatar({
  name,
  seed,
  className,
}: {
  name: string;
  seed: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-12 shrink-0 items-center justify-center rounded-full text-lg font-semibold text-white",
        className,
      )}
      style={{ backgroundColor: `hsl(${hue(seed)} 45% 36%)` }}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
