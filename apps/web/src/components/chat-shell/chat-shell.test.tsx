import { render, cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Sidebar } from "../sidebar/sidebar";
import { ChatHeader, ChatShell } from "./chat-shell";
import { rooms } from "../../test/fixtures";

afterEach(cleanup);

describe("ChatShell and ChatHeader (mobile first)", () => {
  const sidebar = <Sidebar emptyText="none" label="Chats" rooms={rooms} />;

  it("shows the list on phones when no chat is open and the chat when one is", () => {
    const { container, rerender } = render(
      <ChatShell hasActive={false} sidebar={sidebar}>
        <p>chat</p>
      </ChatShell>,
    );
    const aside = container.querySelector("aside");
    const main = container.querySelector("main");
    expect(aside?.className).toMatch(/(^| )flex( |$)/);
    expect(main?.className).toMatch(/(^| )hidden( |$)/);
    expect(screen.getByText("Select a chat to start messaging")).toBeTruthy();
    expect(screen.queryByText("chat")).toBeNull();

    rerender(
      <ChatShell hasActive sidebar={sidebar}>
        <p>chat</p>
      </ChatShell>,
    );
    expect(container.querySelector("aside")?.className).toMatch(/(^| )hidden( |$)/);
    expect(container.querySelector("main")?.className).toMatch(/(^| )flex( |$)/);
    expect(screen.getByText("chat")).toBeTruthy();
  });

  it("keeps both panes visible from the md breakpoint", () => {
    const { container } = render(<ChatShell hasActive sidebar={sidebar} />);
    expect(container.querySelector("aside")?.className).toContain("md:flex");
    expect(container.querySelector("main")?.className).toContain("md:flex");
  });

  it("has a named back link that only exists on small screens, and a heading", () => {
    render(<ChatHeader backHref="/" subtitle="3 members" title="Weekend plans" />);
    const back = screen.getByRole("link", { name: "Back to chats" });
    expect(back.getAttribute("href")).toBe("/");
    expect(back.className).toContain("md:hidden");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Weekend plans");
  });
});
