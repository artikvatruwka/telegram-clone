import { useId, type ComponentProps } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

function Field({ label, ...props }: { label: string } & ComponentProps<typeof Input>) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <Input id={id} {...props} />
    </div>
  );
}

type LoginFormProps = {
  action: (formData: FormData) => void;
  pending?: boolean;
  errorText?: string | undefined;
  defaultUsername?: string;
};

export function LoginForm({
  action,
  pending = false,
  errorText,
  defaultUsername = "",
}: LoginFormProps) {
  const errorId = useId();
  const hasError = errorText !== undefined && errorText !== "";
  const describedBy = hasError ? errorId : undefined;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-chat p-4">
      <form
        action={action}
        aria-busy={pending}
        className="w-full max-w-sm space-y-4 rounded-2xl bg-background p-6 shadow-xl"
      >
        <div>
          <h1 className="text-2xl font-semibold">Sign in</h1>
          <p className="mt-1 text-sm text-muted-foreground">Use your username and password.</p>
        </div>
        <Field
          required
          aria-describedby={describedBy}
          aria-invalid={hasError ? true : undefined}
          autoCapitalize="none"
          autoComplete="username"
          autoCorrect="off"
          defaultValue={defaultUsername}
          label="Username"
          name="username"
          spellCheck={false}
        />
        <Field
          required
          aria-describedby={describedBy}
          aria-invalid={hasError ? true : undefined}
          autoComplete="current-password"
          label="Password"
          name="password"
          type="password"
        />
        {hasError ? (
          <p
            className="rounded-lg bg-danger-notice px-3 py-2 text-sm font-medium text-danger-notice-foreground"
            id={errorId}
            role="alert"
          >
            {errorText}
          </p>
        ) : null}
        <Button className="w-full" disabled={pending} type="submit">
          {pending ? "Signing in…" : "Sign in"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">Demo users: alice, bob, carol.</p>
      </form>
    </main>
  );
}
