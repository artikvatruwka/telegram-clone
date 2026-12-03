import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useConnectionStore } from "../../stores/connection";
import { RequireAuth } from "./require-auth";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

afterEach(() => {
  cleanup();
  replace.mockReset();
  useConnectionStore.setState({ transport: "connecting" });
});

describe("RequireAuth", () => {
  it("renders the chat when the user is signed in", () => {
    useConnectionStore.setState({ transport: "online" });
    render(
      <RequireAuth>
        <p>chat</p>
      </RequireAuth>,
    );
    expect(screen.getByText("chat")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it("redirects to the login page and renders nothing when the session is gone", () => {
    useConnectionStore.setState({ transport: "unauthenticated" });
    render(
      <RequireAuth>
        <p>chat</p>
      </RequireAuth>,
    );
    expect(replace).toHaveBeenCalledWith("/login");
    expect(screen.queryByText("chat")).toBeNull();
  });
});
