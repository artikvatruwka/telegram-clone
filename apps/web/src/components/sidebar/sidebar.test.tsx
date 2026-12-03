import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Sidebar } from "./sidebar";
import { rooms } from "../../test/fixtures";

afterEach(cleanup);

describe("Sidebar", () => {
  const props = { rooms, label: "Chats", emptyText: "No chats yet" };

  it("marks the active chat and announces unread counts in words", () => {
    render(<Sidebar {...props} activeId="r2" />);
    const nav = screen.getByRole("navigation", { name: "Chats" });
    const active = within(nav).getByRole("link", { current: "page" });
    expect(active).toHaveProperty("href", expect.stringContaining("/chat/r2"));
    expect(within(nav).getAllByRole("link")).toHaveLength(3);
    expect(screen.getByText("3 unread messages")).toBeTruthy();
  });

  it("shows loading and empty states", () => {
    render(<Sidebar {...props} loading rooms={[]} />);
    expect(screen.getByRole("navigation", { name: "Chats" }).getAttribute("aria-busy")).toBe(
      "true",
    );
    cleanup();
    render(<Sidebar {...props} rooms={[]} />);
    expect(screen.getByText("No chats yet")).toBeTruthy();
  });

  it("selects a chat on a plain click", () => {
    const onSelect = vi.fn();
    render(<Sidebar {...props} onSelect={onSelect} />);
    fireEvent.click(screen.getAllByRole("link")[0] as HTMLElement);
    expect(onSelect).toHaveBeenCalledWith("r1");
  });

  it("uses the router link it is given", () => {
    const calls: string[] = [];
    render(
      <Sidebar
        {...props}
        linkAs={({ href, children }) => {
          calls.push(href);
          return <span data-testid="custom">{children}</span>;
        }}
      />,
    );
    expect(calls).toEqual(["/chat/r1", "/chat/r2", "/chat/r3"]);
    expect(screen.getAllByTestId("custom")).toHaveLength(3);
  });
});
