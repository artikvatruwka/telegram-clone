import { useId, type ComponentType } from "react";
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
  const Panel: ComponentType = panels[value];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div aria-label={label} className="flex gap-1 border-b border-border px-2" role="tablist">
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
              id={`${baseId}-tab-${tab.id}`}
              role="tab"
              type="button"
              onClick={() => onValueChange(tab.id)}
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
