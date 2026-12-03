import { useVirtualizer, type VirtualItem } from "@tanstack/react-virtual";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { cn } from "../../lib/utils";
import { MessageBubble, type BubbleProps } from "../message-bubble/message-bubble";
import { Button } from "../ui/button";
import { Skeleton } from "../ui/skeleton";

export type MessageItem = Omit<BubbleProps, "onRetry"> & {
  key: string;
  tight?: boolean;
};

type MessageListProps = {
  items: MessageItem[];
  loading?: boolean;
  typingText?: string | undefined;
  onRetry?: (key: string) => void;
  hasOlder?: boolean;
  loadingOlder?: boolean;
  olderError?: boolean;
  onLoadOlder?: () => void;
};

const NEAR_BOTTOM_PX = 120;
const NEAR_TOP_PX = 400;

type MessageListBodyProps = {
  items: MessageItem[];
  loading: boolean;
  loadingOlder: boolean;
  measureElement: (element: Element | null) => void;
  olderError: boolean;
  totalSize: number;
  virtualItems: VirtualItem[];
  onLoadOlder?: (() => void) | undefined;
  onRetry?: ((key: string) => void) | undefined;
};

function MessageListBody({
  items,
  loading,
  loadingOlder,
  measureElement,
  olderError,
  totalSize,
  virtualItems,
  onLoadOlder,
  onRetry,
}: MessageListBodyProps) {
  if (loading) {
    return (
      <div aria-hidden="true" className="space-y-3">
        <Skeleton className="rounded-md h-12 w-1/2" />
        <Skeleton className="rounded-md ml-auto h-12 w-2/5" />
        <Skeleton className="rounded-md h-16 w-3/5" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">No messages yet. Say hello.</p>
    );
  }

  return (
    <>
      {loadingOlder ? (
        <p className="py-2 text-center text-sm text-muted-foreground" role="status">
          Loading older messages…
        </p>
      ) : null}
      {olderError ? (
        <div className="flex justify-center py-2">
          <Button size="sm" variant="outline" onClick={onLoadOlder}>
            Could not load older messages. Try again.
          </Button>
        </div>
      ) : null}
      <ol className="relative w-full" style={{ height: totalSize }}>
        {virtualItems.map((row) => {
          const item = items[row.index];
          if (!item) return null;
          const { key, tight, ...bubble } = item;
          return (
            <li
              key={row.key}
              ref={measureElement}
              aria-posinset={row.index + 1}
              aria-setsize={items.length}
              className={cn("absolute top-0 left-0 w-full", tight === true ? "pb-0.5" : "pb-2")}
              data-index={row.index}
              style={{ transform: `translateY(${row.start}px)` }}
            >
              <MessageBubble {...bubble} onRetry={() => onRetry?.(key)} />
            </li>
          );
        })}
      </ol>
    </>
  );
}

export function MessageList({
  items,
  loading = false,
  typingText,
  onRetry,
  hasOlder = false,
  loadingOlder = false,
  olderError = false,
  onLoadOlder,
}: MessageListProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const previous = useRef<{ first: string | undefined; last: string | undefined; count: number }>({
    first: undefined,
    last: undefined,
    count: 0,
  });

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => 72,
    overscan: 8,
    getItemKey: (index) => items[index]?.key ?? index,
  });

  const lastKey = items.at(-1)?.key;
  const firstKey = items[0]?.key;
  const lastOwn = items.at(-1)?.own ?? false;

  useLayoutEffect(() => {
    if (loading || items.length === 0) return;
    const before = previous.current;
    previous.current = { first: firstKey, last: lastKey, count: items.length };

    if (before.count === 0) {
      virtualizer.scrollToIndex(items.length - 1, { align: "end" });
      return;
    }
    if (before.first !== firstKey && before.last === lastKey) {
      const added = items.findIndex((item) => item.key === before.first);
      if (added > 0) virtualizer.scrollToIndex(added, { align: "start" });
      return;
    }
    if (before.last !== lastKey && (nearBottom.current || lastOwn)) {
      virtualizer.scrollToIndex(items.length - 1, { align: "end" });
    }
  }, [loading, items, firstKey, lastKey, lastOwn, virtualizer]);

  const requestOlder = useCallback(() => {
    if (hasOlder && !loadingOlder && !olderError && !loading) onLoadOlder?.();
  }, [hasOlder, loadingOlder, olderError, loading, onLoadOlder]);

  useEffect(() => {
    const el = scroller.current;
    if (el && items.length > 0 && virtualizer.getTotalSize() <= el.clientHeight) requestOlder();
  }, [items.length, virtualizer, requestOlder]);

  function handleScroll() {
    const el = scroller.current;
    if (!el) return;
    nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    if (el.scrollTop < NEAR_TOP_PX) requestOlder();
  }

  return (
    <div
      ref={scroller}
      aria-busy={loading}
      aria-label="Messages"
      aria-live="polite"
      aria-relevant="additions"
      className="h-full overflow-y-auto bg-chat px-3 py-3 md:px-4"
      role="log"
      onScroll={handleScroll}
    >
      <MessageListBody
        items={items}
        loading={loading}
        loadingOlder={loadingOlder}
        measureElement={virtualizer.measureElement}
        olderError={olderError}
        totalSize={virtualizer.getTotalSize()}
        virtualItems={virtualizer.getVirtualItems()}
        onLoadOlder={onLoadOlder}
        onRetry={onRetry}
      />
      <p className="mt-2 min-h-5 text-sm text-muted-foreground">{typingText}</p>
    </div>
  );
}
