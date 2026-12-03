import { render, cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "./login-form";

afterEach(cleanup);

describe("LoginForm", () => {
  it("has labelled username and password fields that password managers understand", () => {
    render(<LoginForm action={vi.fn()} />);
    const username = screen.getByLabelText("Username");
    const password = screen.getByLabelText("Password");
    expect(username.getAttribute("autocomplete")).toBe("username");
    expect(password.getAttribute("autocomplete")).toBe("current-password");
    expect(password.getAttribute("type")).toBe("password");
    expect((username as HTMLInputElement).required).toBe(true);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Sign in");
  });

  it("shows the error as an alert and ties it to both fields", () => {
    render(
      <LoginForm
        action={vi.fn()}
        defaultUsername="alice"
        errorText="Wrong username or password."
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("Wrong username or password.");
    for (const field of [screen.getByLabelText("Username"), screen.getByLabelText("Password")]) {
      expect(field.getAttribute("aria-invalid")).toBe("true");
      expect(field.getAttribute("aria-describedby")).toBe(alert.id);
    }
    expect(screen.getByLabelText<HTMLInputElement>("Username").value).toBe("alice");
  });

  it("disables the button and says so while signing in", () => {
    render(<LoginForm pending action={vi.fn()} />);
    const button = screen.getByRole("button", { name: "Signing in…" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });
});
