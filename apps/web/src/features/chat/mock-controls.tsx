"use client";

import { useState } from "react";
import { Button } from "../../components/ui/button";
import { getMockTransport } from "../../transport";

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input
        checked={checked}
        className="size-5 accent-primary"
        type="checkbox"
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

export function MockControls() {
  const [failing, setFailing] = useState(false);
  const [offline, setOffline] = useState(false);

  return (
    <details className="border-t border-border bg-background px-3 py-2 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring">
        Mock server controls
      </summary>
      <div className="flex flex-col gap-1 pb-2">
        <Toggle
          checked={failing}
          label="Simulate server errors"
          onChange={(checked) => {
            setFailing(checked);
            getMockTransport()?.setFailing(checked);
          }}
        />
        <Toggle
          checked={offline}
          label="Go offline"
          onChange={(checked) => {
            setOffline(checked);
            getMockTransport()?.setOnline(!checked);
          }}
        />
        <Button size="sm" variant="outline" onClick={() => getMockTransport()?.simulateIncoming()}>
          Receive a message
        </Button>
      </div>
    </details>
  );
}
