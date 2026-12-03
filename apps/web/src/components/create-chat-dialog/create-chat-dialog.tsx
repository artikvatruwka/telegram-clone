import { createRoomRequest, zodFields, type CreateRoomRequest } from "@chat/contracts";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { hasText } from "../../lib/utils";

const ERROR_TEXT: Record<string, string> = {
  required: "Pick at least one person.",
  too_short: "Pick at least one person.",
  too_long: "This is too long.",
  invalid: "This is not valid.",
};

type CreateChatDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  users: Array<{ id: string; name: string }>;
  onCreate: (request: CreateRoomRequest) => void;
  pending?: boolean;

  errorText?: string | undefined;
};

export function CreateChatDialog({
  open,
  onOpenChange,
  users,
  onCreate,
  pending = false,
  errorText,
}: CreateChatDialogProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [fieldCode, setFieldCode] = useState<string | null>(null);
  const errorId = useId();
  const titleId = useId();
  const descriptionId = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  function changeOpen(next: boolean) {
    if (!next) {
      setSelected([]);
      setTitle("");
      setFieldCode(null);
    }
    onOpenChange(next);
  }

  function toggle(id: string) {
    setFieldCode(null);
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = createRoomRequest.safeParse({
      memberIds: selected,
      ...(selected.length > 1 && title.trim() ? { title } : {}),
    });
    if (!parsed.success) {
      setFieldCode(zodFields(parsed.error).memberIds ?? "invalid");
      return;
    }
    onCreate(parsed.data);
  }

  const message = fieldCode === null ? errorText : (ERROR_TEXT[fieldCode] ?? ERROR_TEXT.invalid);

  return (
    <dialog
      ref={dialog}
      aria-describedby={descriptionId}
      aria-labelledby={titleId}
      className="m-0 mt-auto w-full max-w-none rounded-t-2xl bg-background p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-foreground shadow-xl backdrop:bg-black/50 sm:m-auto sm:max-w-md sm:rounded-2xl sm:p-6"
      onClose={() => changeOpen(false)}
    >
      <div className="flex max-h-[80vh] flex-col gap-4">
        <h2 className="text-lg font-semibold" id={titleId}>
          New chat
        </h2>
        <p className="text-sm text-muted-foreground" id={descriptionId}>
          Pick one person for a direct chat, or several for a group.
        </p>
        <form className="flex min-h-0 flex-col gap-4" onSubmit={submit}>
          <fieldset className="min-h-0 overflow-y-auto">
            <legend className="mb-2 text-sm font-medium">People</legend>
            <ul className="space-y-1">
              {users.map((user) => (
                <li key={user.id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-muted">
                    <input
                      checked={selected.includes(user.id)}
                      className="size-5 accent-primary"
                      type="checkbox"
                      onChange={() => toggle(user.id)}
                    />
                    {user.name}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          {selected.length > 1 ? (
            <Input
              aria-label="Group name (optional)"
              maxLength={100}
              placeholder="Group name (optional)"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          ) : null}
          {hasText(message) ? (
            <p className="text-sm font-medium text-destructive" id={errorId} role="alert">
              {message}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => changeOpen(false)}>
              Cancel
            </Button>
            <Button disabled={pending} type="submit">
              Create
            </Button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
