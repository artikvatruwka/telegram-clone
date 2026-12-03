import type { MouseEvent, ReactNode } from "react";

export type LinkProps = {
  href: string;
  className?: string;
  children?: ReactNode;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  "aria-current"?: "page" | undefined;
};

export function DefaultLink({ children, ...props }: LinkProps) {
  return <a {...props}>{children}</a>;
}
