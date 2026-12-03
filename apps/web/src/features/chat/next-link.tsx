"use client";

import Link from "next/link";
import type { LinkProps } from "../../components/ui/link";

export function NextLink({ children, ...props }: LinkProps) {
  return <Link {...props}>{children}</Link>;
}
