import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "globals.css"), "utf8");
const [lightCss = "", darkCss = ""] = css.split("@media (prefers-color-scheme: dark)");

function tokens(source: string): Record<string, string> {
  return Object.fromEntries(
    [...source.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2]]),
  );
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.039_28 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

const pairs: Array<[string, string]> = [
  ["foreground", "background"],
  ["muted-foreground", "background"],
  ["muted-foreground", "muted"],
  ["primary-foreground", "primary"],
  ["primary", "background"],
  ["destructive", "background"],
  ["bubble-danger", "bubble-own"],
  ["bubble-danger", "bubble-other"],
  ["bubble-own-foreground", "bubble-own"],
  ["bubble-own-muted", "bubble-own"],
  ["bubble-other-foreground", "bubble-other"],
  ["bubble-other-muted", "bubble-other"],
  ["foreground", "chat-background"],
  ["muted-foreground", "chat-background"],
  ["notice-foreground", "notice"],
  ["danger-notice-foreground", "danger-notice"],
];

describe.each([
  ["light", lightCss],
  ["dark", darkCss],
])("%s theme colour contrast", (_name, source) => {
  const t = tokens(source);

  it.each(pairs)("%s on %s is at least 4.5:1", (fg, bg) => {
    const [fgColor, bgColor] = [t[fg], t[bg]];
    if (fgColor === undefined || bgColor === undefined) {
      throw new Error(`missing token ${fg} or ${bg}`);
    }
    expect(contrast(fgColor, bgColor)).toBeGreaterThanOrEqual(4.5);
  });
});
