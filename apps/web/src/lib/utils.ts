export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function hasText(value: string | null | undefined): value is string {
  return value !== undefined && value !== null && value !== "";
}
