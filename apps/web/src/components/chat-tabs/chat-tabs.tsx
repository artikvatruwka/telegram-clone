import { useId, useRef, type ComponentType, type KeyboardEvent } from "react";
import { cn } from "../../lib/utils";

type ChatTabsProps<Id extends string> = {
  label: string;
  tabs: ReadonlyArray<{ id: Id; label: string }>;

  panels: Record<Id, ComponentType>;
  value: Id;
  onValueChange: (value: Id) => void;
};

export function ChatTabs<Id extends string>({
  label,
  tabs,
  panels,
  value,
  onValueChange,
}: ChatTabsProps<Id>) {
  const baseId = useId();
  const list = useRef<HTMLDivElement>(null);
  const Panel: ComponentType = panels[value];

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    const index = tabs.findIndex((tab) => tab.id === value);
    const jumps: Record<string, number> = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const target = jumps[event.key];
    const next = target === undefined ? undefined : tabs[target];
    if (!next) return;
    event.preventDefault();
    onValueChange(next.id);
    list.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={list}
        aria-label={label}
        className="flex gap-1 border-b border-border px-2"
        role="tablist"
      >
        {tabs.map((tab) => {
          const selected = tab.id === value;
          return (
            <button
              key={tab.id}
              aria-controls={selected ? `${baseId}-panel` : undefined}
              aria-selected={selected}
              className={cn(
                "flex-1 border-b-2 px-3 py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring",
                selected
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground",
              )}
              data-tab={tab.id}
              id={`${baseId}-tab-${tab.id}`}
              role="tab"
              tabIndex={selected ? 0 : -1}
              type="button"
              onClick={() => onValueChange(tab.id)}
              onKeyDown={handleKeyDown}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div
        aria-labelledby={`${baseId}-tab-${value}`}
        className="min-h-0 flex-1 overflow-y-auto"
        id={`${baseId}-panel`}
        role="tabpanel"
      >
        <Panel />
      </div>
    </div>
  );
}
