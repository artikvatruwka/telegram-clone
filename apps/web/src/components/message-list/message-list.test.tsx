import { render, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MessageList } from "./message-list";
import { items } from "../../test/fixtures";
import { mockLayout } from "../../test/virtual";

mockLayout();

afterEach(cleanup);

describe("MessageList", () => {
  it("is a polite live log with the messages and the typing line", () => {
    render(<MessageList items={items} typingText="Alice is typing…" />);
    const log = screen.getByRole("log", { name: "Messages" });
    expect(log.getAttribute("aria-live")).toBe("polite");
    expect(within(log).getAllByRole("listitem")).toHaveLength(items.length);
    expect(screen.getByText("Alice is typing…")).toBeTruthy();
  });

  it("calls onRetry with the key of the failed message", () => {
    const onRetry = vi.fn();
    render(<MessageList items={items} onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledWith("m5");
  });

  it("shows empty and loading states", () => {
    render(<MessageList items={[]} />);
    expect(screen.getByText("No messages yet. Say hello.")).toBeTruthy();
    cleanup();
    render(<MessageList loading items={[]} />);
    expect(screen.getByRole("log").getAttribute("aria-busy")).toBe("true");
  });

  it("renders only the visible rows of a very long conversation", () => {
    const many = Array.from({ length: 1000 }, (_, i) => ({
      key: `k${i}`,
      text: `message ${i}`,
      time: "10:00",
      own: i % 2 === 0,
    }));
    render(<MessageList items={many} />);
    const rows = within(screen.getByRole("log")).getAllByRole("listitem");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThan(40);
    expect(rows[0]?.getAttribute("aria-setsize")).toBe("1000");
  });

  it("asks for older messages when the top is in view, once it has them to ask for", () => {
    const onLoadOlder = vi.fn();
    render(<MessageList hasOlder items={items} onLoadOlder={onLoadOlder} />);
    expect(onLoadOlder).toHaveBeenCalled();
  });

  it("does not ask when there is nothing older, a load is running, or the last try failed", () => {
    const onLoadOlder = vi.fn();
    const cases = [
      {},
      { hasOlder: true, loadingOlder: true },
      { hasOlder: true, olderError: true },
    ];
    for (const extra of cases) {
      render(<MessageList items={items} onLoadOlder={onLoadOlder} {...extra} />);
      cleanup();
    }
    expect(onLoadOlder).not.toHaveBeenCalled();
  });

  it("shows the loading line and a retry button that calls onLoadOlder", () => {
    const onLoadOlder = vi.fn();
    const loading = render(<MessageList hasOlder loadingOlder items={items} />);
    expect(screen.getByRole("status").textContent).toBe("Loading older messages…");
    loading.unmount();
    render(<MessageList hasOlder olderError items={items} onLoadOlder={onLoadOlder} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Could not load older messages. Try again." }),
    );
    expect(onLoadOlder).toHaveBeenCalledTimes(1);
  });

  it("draws one avatar at the end of each run from the same person, like Telegram", () => {
    const id = "0198a3b4-7c5d-7a11-8b2e-000000000002";
    const other = (key: string, first: boolean, last: boolean) => ({
      key,
      text: key,
      time: "10:00",
      own: false,
      indent: true,
      avatarName: "Bob",
      ...(first ? { senderName: "Bob" } : {}),
      ...(last ? { senderId: id } : {}),
    });
    const run = [other("a", true, false), other("b", false, false), other("c", false, true)];
    render(<MessageList items={run} />);
    const rows = within(screen.getByRole("log")).getAllByRole("listitem");
    const avatars = rows.map((row) => row.querySelectorAll("span.rounded-full").length);
    const names = rows.map((row) => row.textContent.startsWith("Bob"));
    expect(avatars).toEqual([0, 0, 1]);
    expect(names).toEqual([true, false, false]);
  });
});
