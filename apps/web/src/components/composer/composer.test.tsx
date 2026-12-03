import { render, cleanup, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Composer } from "./composer";

afterEach(cleanup);

function ComposerHarness({
  onSend,
  onTyping,
}: {
  onSend: (t: string) => void;
  onTyping?: () => void;
}) {
  const [value, setValue] = useState("");
  return (
    <Composer
      value={value}
      onChange={setValue}
      onSend={onSend}
      {...(onTyping ? { onTyping } : {})}
    />
  );
}

describe("Composer", () => {
  const input = () => screen.getByRole("textbox", { name: "Message" });

  it("blocks an empty or whitespace-only message and explains why", () => {
    const onSend = vi.fn();
    render(<ComposerHarness onSend={onSend} />);
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(screen.getByRole("alert").textContent).toBe("Write a message first.");
    expect(input().getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(input(), { target: { value: "   \n " } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(onSend).not.toHaveBeenCalled();
  });

  it("sends the cleaned text, clears the field and reports typing", () => {
    const onSend = vi.fn();
    const onTyping = vi.fn();
    render(<ComposerHarness onSend={onSend} onTyping={onTyping} />);
    fireEvent.change(input(), { target: { value: "  hi there\u0000  " } });
    expect(onTyping).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(onSend).toHaveBeenCalledWith("hi there");
    expect((input() as HTMLTextAreaElement).value).toBe("");
  });

  it("Enter sends, Shift+Enter does not", () => {
    const onSend = vi.fn();
    render(<ComposerHarness onSend={onSend} />);
    fireEvent.change(input(), { target: { value: "one" } });
    fireEvent.keyDown(input(), { key: "Enter", shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(onSend).toHaveBeenCalledWith("one");
  });

  it("rejects text over the limit", () => {
    const onSend = vi.fn();
    render(<ComposerHarness onSend={onSend} />);
    fireEvent.change(input(), { target: { value: "a".repeat(4001) } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(screen.getByRole("alert").textContent).toBe("The message is too long.");
    expect(onSend).not.toHaveBeenCalled();
  });
});
