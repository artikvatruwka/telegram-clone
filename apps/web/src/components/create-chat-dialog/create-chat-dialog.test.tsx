import { render, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CreateChatDialog } from "./create-chat-dialog";
import { users } from "../../test/fixtures";

afterEach(cleanup);

describe("CreateChatDialog", () => {
  function setup(extra: { errorText?: string } = {}) {
    const onCreate = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <CreateChatDialog
        open
        users={users}
        onCreate={onCreate}
        onOpenChange={onOpenChange}
        {...extra}
      />,
    );
    return { onCreate, onOpenChange };
  }

  it("is an accessible dialog with a labelled list of people", async () => {
    setup();
    const dialog = screen.getByRole("dialog", { name: "New chat" });
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(3);
  });

  it("needs at least one person", () => {
    const { onCreate } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(screen.getByRole("alert").textContent).toBe("Pick at least one person.");
    expect(onCreate).not.toHaveBeenCalled();
  });

  it("one person gives a direct request without a title field", () => {
    const { onCreate } = setup();
    fireEvent.click(screen.getByRole("checkbox", { name: "Bob Smith" }));
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(onCreate).toHaveBeenCalledWith({ memberIds: [users[1]?.id] });
  });

  it("two people show a group name field and send it", () => {
    const { onCreate } = setup();
    fireEvent.click(screen.getByRole("checkbox", { name: "Bob Smith" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Carol Diaz" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Group name (optional)" }), {
      target: { value: " Trip " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(onCreate).toHaveBeenCalledWith({
      memberIds: [users[1]?.id, users[2]?.id],
      title: "Trip",
    });
  });

  it("shows a failure text given by the caller", () => {
    setup({ errorText: "Could not create the chat." });
    expect(screen.getByRole("alert").textContent).toBe("Could not create the chat.");
  });
});
