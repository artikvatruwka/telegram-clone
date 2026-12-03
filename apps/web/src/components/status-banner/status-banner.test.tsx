import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StatusBanner } from "./status-banner";

afterEach(cleanup);

describe("StatusBanner", () => {
  it.each([
    ["offline", "status"],
    ["connecting", "status"],
    ["error", "alert"],
  ] as const)("%s uses role %s", (tone, role) => {
    render(<StatusBanner detail="Error ID: abc" message="Something" tone={tone} />);
    expect(screen.getByRole(role).textContent).toContain("Something");
    expect(screen.getByRole(role).textContent).toContain("Error ID: abc");
  });

  it("runs its action", () => {
    const onClick = vi.fn();
    render(
      <StatusBanner action={{ label: "Try again", onClick }} message="Offline" tone="offline" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onClick).toHaveBeenCalled();
  });
});
