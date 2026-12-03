import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { ChatTabs } from "./chat-tabs";

afterEach(cleanup);

describe("ChatTabs", () => {
  function All() {
    return <p>All panel</p>;
  }
  function Favourites() {
    return <p>Favourites panel</p>;
  }
  const tabs = [
    { id: "all", label: "All" },
    { id: "favourites", label: "Favourites" },
  ] as const;

  function Harness() {
    const [value, setValue] = useState<"all" | "favourites">("all");
    return (
      <ChatTabs
        label="Chat filter"
        panels={{ all: All, favourites: Favourites }}
        tabs={tabs}
        value={value}
        onValueChange={setValue}
      />
    );
  }

  it("renders the component of the active tab", () => {
    render(<Harness />);
    expect(screen.getByText("All panel")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Favourites" }));
    expect(screen.getByText("Favourites panel")).toBeTruthy();
    expect(screen.queryByText(/All panel/)).toBeNull();
    expect(screen.getByRole("tab", { name: "Favourites" }).getAttribute("aria-selected")).toBe(
      "true",
    );
  });

  it("keeps every tab in the normal tab order and switches on click", () => {
    render(<Harness />);
    const all = screen.getByRole("tab", { name: "All" });
    const fav = screen.getByRole("tab", { name: "Favourites" });
    expect(all.tabIndex).toBe(0);
    expect(fav.tabIndex).toBe(0);
    fireEvent.click(fav);
    expect(screen.getByText("Favourites panel")).toBeTruthy();
    expect(fav.getAttribute("aria-selected")).toBe("true");
    expect(all.getAttribute("aria-selected")).toBe("false");
  });
});
