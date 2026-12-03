import { render, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useBootstrap } from "../../hooks/use-bootstrap";
import { useRoomsStore } from "../../stores/rooms";
import { useUiStore } from "../../stores/ui";
import { setTransport } from "../../transport";
import { MockTransport } from "../../transport/mock";
import { AppProviders } from "./app-providers";
import { RoomSidebar } from "./room-sidebar";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock("next-auth/react", () => ({ signOut: vi.fn() }));

function App() {
  useBootstrap();
  return <RoomSidebar />;
}

let transport: MockTransport;

beforeEach(() => {
  transport = new MockTransport({ delay: () => 0, botDelay: () => 30 });
  setTransport(transport);
  useRoomsStore.setState({
    me: null,
    users: [],
    rooms: {},
    order: [],
    loaded: false,
    status: "idle",
    error: null,
  });
  useUiStore.setState({ pendingRoomId: null, drafts: {}, typing: {} });
});

afterEach(() => {
  cleanup();
  setTransport(undefined);
});

function renderSidebar() {
  render(
    <AppProviders>
      <App />
    </AppProviders>,
  );
}

describe("RoomSidebar tabs", () => {
  it("shows All and Favourites tabs, with an empty favourites message", async () => {
    renderSidebar();
    expect(await screen.findByRole("tab", { name: "All", selected: true })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByRole("listitem").length).toBeGreaterThan(3));
    fireEvent.click(screen.getByRole("tab", { name: "Favourites" }));
    expect(await screen.findByText(/No favourites yet/)).toBeTruthy();
  });

  it("lists only starred chats under Favourites and keeps them under All", async () => {
    const rooms = await transport.listRooms();
    const starred = rooms.find((room) => room.kind === "group");
    if (!starred) throw new Error("seed has a group");
    await transport.setFavourite(starred.id, true);

    renderSidebar();
    await waitFor(() => expect(screen.getAllByRole("listitem").length).toBe(rooms.length));
    fireEvent.click(screen.getByRole("tab", { name: "Favourites" }));
    const panel = await screen.findByRole("tabpanel");
    await waitFor(() => expect(within(panel).getAllByRole("listitem")).toHaveLength(1));
    expect(within(panel).getByText(starred.title ?? "")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "All" }));
    await waitFor(() => expect(screen.getAllByRole("listitem").length).toBe(rooms.length));
  });

  it("shows unread badges and previews from the store", async () => {
    renderSidebar();
    await waitFor(() => expect(screen.getAllByRole("listitem").length).toBeGreaterThan(3));
    expect(screen.getAllByText(/unread message/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Tell me what you think/)).toBeTruthy();
  });
});
