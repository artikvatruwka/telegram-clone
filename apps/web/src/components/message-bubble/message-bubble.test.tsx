import { render, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MessageBubble } from "./message-bubble";

afterEach(cleanup);

describe("MessageBubble", () => {
  const base = { text: "Hello", time: "09:00" };

  it.each([
    ["pending", "Sending"],
    ["sent", "Sent"],
    ["failed", "Not sent"],
  ] as const)("own message %s is described for screen readers", (status, label) => {
    render(<MessageBubble {...base} own status={status} />);
    expect(screen.getAllByText(label).length).toBeGreaterThan(0);
  });

  it("offers Retry only when failed, and calls it", () => {
    const onRetry = vi.fn();
    const { rerender } = render(<MessageBubble {...base} own status="failed" onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    rerender(<MessageBubble {...base} own status="sent" onRetry={onRetry} />);
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("renders markup as plain text", () => {
    const { container } = render(
      <MessageBubble {...base} own={false} text="<b>x</b><img src=x onerror=alert(1)>" />,
    );
    expect(container.querySelector("b")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText(/<b>x<\/b>/)).toBeTruthy();
  });

  it("shows the sender name in groups", () => {
    render(<MessageBubble {...base} own={false} senderName="Alice" />);
    expect(screen.getByText("Alice")).toBeTruthy();
  });

  it("shows a decorative avatar with the initial in groups, and none otherwise", () => {
    const group = render(
      <MessageBubble
        {...base}
        avatarName="Alice"
        own={false}
        senderId="0198a3b4-7c5d-7a11-8b2e-000000000001"
        senderName="Alice"
      />,
    );
    const avatar = group.container.querySelector("span[aria-hidden='true']");
    expect(avatar?.textContent).toBe("A");
    group.unmount();
    const direct = render(<MessageBubble {...base} own={false} />);
    expect(direct.container.querySelector("span[aria-hidden='true']")).toBeNull();
  });

  it("keeps the space of the avatar in the middle of a run, without drawing one", () => {
    const { container } = render(<MessageBubble {...base} indent own={false} />);
    const spacer = container.querySelector("span[aria-hidden='true']");
    expect(spacer?.textContent).toBe("");
    expect(spacer?.className).toContain("size-8");
  });
});
