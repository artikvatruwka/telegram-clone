"use client";

import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { toLoginError, type LoginError } from "../../auth/login-error";
import { LoginForm } from "../../components/login-form/login-form";

type LoginState = { error?: LoginError; username?: string };

const ERROR_TEXT: Record<LoginError, string> = {
  required: "Enter your username and password.",
  credentials: "Wrong username or password.",
  internal: "Something went wrong on our side. Please try again.",
};

function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export function LoginScreen() {
  const router = useRouter();

  const [state, action, pending] = useActionState<LoginState, FormData>(
    async (_previous, formData) => {
      const username = formText(formData, "username").trim();
      const password = formText(formData, "password");
      if (username === "" || password === "") return { error: "required", username };
      const result = await signIn("credentials", { redirect: false, username, password });
      if (result?.ok === true) {
        router.replace("/");
        router.refresh();
        return {};
      }
      return { error: toLoginError(result?.error), username };
    },
    {},
  );

  return (
    <LoginForm
      action={action}
      defaultUsername={state.username ?? ""}
      errorText={state.error ? ERROR_TEXT[state.error] : undefined}
      pending={pending}
    />
  );
}
