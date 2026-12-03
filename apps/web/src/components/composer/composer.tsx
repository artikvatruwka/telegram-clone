import { messageText, zodFields } from "@chat/contracts";
import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "../ui/button";
import { SendIcon } from "../ui/icons";
import { Textarea } from "../ui/textarea";

const ERROR_TEXT: Record<string, string> = {
  required: "Write a message first.",
  too_long: "The message is too long.",
  invalid: "This message is not valid.",
};

type ComposerProps = {
  value: string;
  onChange: (value: string) => void;

  onSend: (text: string) => void;
  onTyping?: () => void;
  disabled?: boolean;
};

export function Composer({ value, onChange, onSend, onTyping, disabled }: ComposerProps) {
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const errorId = useId();

  function submit() {
    const parsed = messageText.safeParse(value);
    if (!parsed.success) {
      setErrorCode(zodFields(parsed.error)._ ?? "invalid");
      return;
    }
    setErrorCode(null);
    onSend(parsed.data);
    onChange("");
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  const errorText = errorCode === null ? undefined : (ERROR_TEXT[errorCode] ?? ERROR_TEXT.invalid);
  const hasError = errorText !== undefined && errorText !== "";

  return (
    <form
      className="border-t border-border bg-background p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      onSubmit={handleSubmit}
    >
      <div className="flex items-end gap-2">
        <Textarea
          aria-describedby={hasError ? errorId : undefined}
          aria-invalid={hasError ? true : undefined}
          aria-label="Message"
          disabled={disabled}
          placeholder="Write a message"
          rows={1}
          value={value}
          onChange={(event) => {
            setErrorCode(null);
            onChange(event.target.value);
            onTyping?.();
          }}
          onKeyDown={handleKeyDown}
        />
        <Button aria-label="Send message" disabled={disabled} size="icon" type="submit">
          <SendIcon aria-hidden="true" className="size-5" />
        </Button>
      </div>
      {hasError ? (
        <p className="mt-2 px-2 text-sm font-medium text-destructive" id={errorId} role="alert">
          {errorText}
        </p>
      ) : null}
    </form>
  );
}
