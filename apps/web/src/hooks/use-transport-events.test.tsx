import type { Room } from "@chat/contracts";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useConnectionStore } from "../stores/connection";
import { useRoomsStore } from "../stores/rooms";
import { setTransport, type Transport, type TransportEvents } from "../transport";
import { useTransportEvents } from "./use-transport-events";

const ROOM = "0198a3b4-7c5d-7a11-8b2e-000000000010";
const AT = "2026-12-03T10:00:00.000Z";

const room = (lastMessageAt: string | null): Room => ({
  id: ROOM,
  kind: "direct",
  title: null,
  members: [],
  lastMessageAt,
  lastReadAt: null,
  unreadCount: 0,
  isFavourite: false,
  lastMessage: null,
  createdAt: AT,
});

let events: Partial<TransportEvents>;
const syncRooms = vi.fn(() => Promise.resolve());

beforeEach(() => {
  syncRooms.mockClear();
  useRoomsStore.setState({ rooms: { [ROOM]: room(AT) }, order: [ROOM] });
  useConnectionStore.setState({ transport: "connecting", browserOnline: true });
  setTransport({
    subscribe: (handlers: Partial<TransportEvents>) => {
      events = handlers;
      return () => undefined;
    },
    syncRooms,
  } as unknown as Transport);
});

afterEach(() => setTransport(undefined));

describe("useTransportEvents", () => {
  it("asks for what was missed when the connection comes back", () => {
    renderHook(() => useTransportEvents());
    act(() => events.onConnection?.("online"));
    expect(syncRooms).toHaveBeenCalledWith([{ roomId: ROOM, lastMessageAt: AT }]);
    expect(useConnectionStore.getState().transport).toBe("online");
  });

  it("does not sync for a connecting status or when there are no rooms", () => {
    useRoomsStore.setState({ rooms: {}, order: [] });
    renderHook(() => useTransportEvents());
    act(() => events.onConnection?.("connecting"));
    act(() => events.onConnection?.("online"));
    expect(syncRooms).not.toHaveBeenCalled();
  });

  it("does not fail when the sync is refused", async () => {
    syncRooms.mockRejectedValueOnce(new Error("RATE_LIMITED"));
    renderHook(() => useTransportEvents());
    act(() => events.onConnection?.("online"));
    await Promise.resolve();
    expect(useConnectionStore.getState().transport).toBe("online");
  });
});
