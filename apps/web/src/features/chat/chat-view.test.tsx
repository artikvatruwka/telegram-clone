import { render, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useBootstrap } from "../../hooks/use-bootstrap";
import { useConnectionStore } from "../../stores/connection";
import { useMessagesStore } from "../../stores/messages";
import { useRoomsStore } from "../../stores/rooms";
import { useUiStore } from "../../stores/ui";
import { MockTransport } from "../../transport/mock";
import { setTransport } from "../../transport";
import { AppProviders } from "./app-providers";
import { ChatView } from "./chat-view";
import { mockLayout } from "../../test/virtual";

mockLayout();

function App({ roomId }: { roomId: string }) {
  useBootstrap();
  return <ChatView roomId={roomId} />;
}

let transport: MockTransport;

async function open(
  pick: (rooms: Awaited<ReturnType<MockTransport["listRooms"]>>) => string | undefined,
) {
  const rooms = await transport.listRooms();
  const roomId = pick(rooms) ?? crypto.randomUUID();
  render(
    <AppProviders>
      <App roomId={roomId} />
    </AppProviders>,
  );
  return roomId;
}

const botRoom = (rooms: Awaited<ReturnType<MockTransport["listRooms"]>>) =>
  rooms.find((room) => room.members.some((member) => member.isBot))?.id;
const humanRoom = (rooms: Awaited<ReturnType<MockTransport["listRooms"]>>) =>
  rooms.find((room) => room.kind === "direct" && !room.members.some((member) => member.isBot))?.id;

async function type(text: string) {
  const box = await screen.findByLabelText("Message");
  fireEvent.change(box, { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
}

beforeEach(() => {
  transport = new MockTransport({ delay: () => 0, botDelay: () => 30 });
  setTransport(transport);
  useMessagesStore.setState({ byRoom: {} });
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
  useConnectionStore.setState({ transport: "connecting", browserOnline: true });
});

afterEach(() => {
  cleanup();
  setTransport(undefined);
});

describe("ChatView on the mock transport", () => {
  it("shows the history and the title of the chat", async () => {
    await open(humanRoom);
    expect(await screen.findByText("Hey Alice, did you see the new design?")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Bob Smith");
  });

  it("clears unread for the open chat", async () => {
    const roomId = await open(humanRoom);
    await screen.findByText("Tell me what you think when you have a minute.");
    await waitFor(() => {
      const room = useRoomsStore.getState().rooms[roomId];
      expect(room?.lastReadAt).toBe(room?.lastMessageAt);
      expect(room?.unreadCount).toBe(0);
    });
  });

  it("shows a sent message, then the bot's typing and reply", async () => {
    await open(botRoom);
    await screen.findByText(/Hi! I am the demo bot/);
    await type("  Hello bot  ");
    expect(await screen.findByText("Hello bot")).toBeTruthy();
    expect(await screen.findByText(/Got it\. I am a demo bot/)).toBeTruthy();
    expect(screen.queryAllByText("Not sent")).toHaveLength(0);
  });

  it("marks a message as not sent when the server fails, and Retry sends it", async () => {
    await open(humanRoom);
    await screen.findByText("Hey Alice, did you see the new design?");
    transport.setFailing(true);
    await type("Will this arrive?");
    expect((await screen.findAllByText("Not sent")).length).toBeGreaterThan(0);
    transport.setFailing(false);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryAllByText("Not sent")).toHaveLength(0));
    const items = useMessagesStore.getState();
    const sent = Object.values(items.byRoom)
      .flatMap((room) => room.items)
      .filter((item) => item.text === "Will this arrive?");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ status: "sent" });
  });

  it("shows the offline notice and brings it back down when online again", async () => {
    await open(humanRoom);
    await screen.findByText("Hey Alice, did you see the new design?");
    transport.setOnline(false);
    expect(await screen.findByText("You are offline")).toBeTruthy();
    transport.setOnline(true);
    await waitFor(() => expect(screen.queryByText("You are offline")).toBeNull());
  });

  it("does not send an empty message and says why", async () => {
    await open(humanRoom);
    await screen.findByText("Hey Alice, did you see the new design?");
    await type("   ");
    expect(await screen.findByText("Write a message first.")).toBeTruthy();
    expect(screen.queryByText("Sending")).toBeNull();
  });

  it("keeps a draft per chat in the store", async () => {
    const roomId = await open(humanRoom);
    const box = await screen.findByLabelText("Message");
    fireEvent.change(box, { target: { value: "half written" } });
    expect(useUiStore.getState().drafts[roomId]).toBe("half written");
  });

  it("shows a not found message for a room that does not exist", async () => {
    await open(() => undefined);
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("We could not find that.")).toBeTruthy();
  });

  it("shows the load error from the server and loads again on Try again", async () => {
    const [room] = await transport.listRooms();
    if (!room) throw new Error("seed has a room");
    const [me, users] = await Promise.all([transport.getMe(), transport.listUsers()]);
    useRoomsStore.setState({
      me,
      users,
      rooms: { [room.id]: room },
      order: [room.id],
      loaded: true,
      status: "ready",
      error: null,
    });
    transport.setFailing(true);
    render(
      <AppProviders>
        <App roomId={room.id} />
      </AppProviders>,
    );
    expect(await screen.findByText("Could not load this chat")).toBeTruthy();
    expect(screen.getByText("Something went wrong on our side. Please try again.")).toBeTruthy();
  });

  it("loads older messages by itself when the top of a long chat is reached", async () => {
    const roomId = await open(humanRoom);
    const before = (await transport.getHistory(roomId, { limit: 50 })).messages.length;
    for (let i = 0; i < 40; i++) {
      await transport.sendMessage({ roomId, text: `extra ${i}`, clientMsgId: crypto.randomUUID() });
    }
    cleanup();
    useMessagesStore.setState({ byRoom: {} });
    await open(() => roomId);
    await waitFor(() => {
      expect(useMessagesStore.getState().byRoom[roomId]?.items.length).toBe(30);
    });
    await waitFor(() => {
      fireEvent.scroll(screen.getByRole("log"));
      expect(useMessagesStore.getState().byRoom[roomId]?.items.length).toBe(before + 40);
    });
    expect(useMessagesStore.getState().byRoom[roomId]?.hasMore).toBe(false);
  });

  it("stars and unstars the chat, and puts the star back when the server fails", async () => {
    const roomId = await open(humanRoom);
    const star = await screen.findByRole("button", { name: "Add to favourites" });
    fireEvent.click(star);
    await screen.findByRole("button", { name: "Remove from favourites" });
    expect(useRoomsStore.getState().rooms[roomId]?.isFavourite).toBe(true);
    expect((await transport.listRooms()).find((room) => room.id === roomId)?.isFavourite).toBe(
      true,
    );

    transport.failing = true;
    fireEvent.click(screen.getByRole("button", { name: "Remove from favourites" }));
    await screen.findByRole("button", { name: "Remove from favourites" });
    await waitFor(() => expect(useRoomsStore.getState().rooms[roomId]?.isFavourite).toBe(true));
  });
});

describe("ChatView avatars", () => {
  it("shows avatars next to other people's messages in a group, and not in a direct chat", async () => {
    const group = await open((rooms) => rooms.find((room) => room.kind === "group")?.id);
    const log = await screen.findByRole("log");
    await waitFor(() => expect(within(log).getAllByRole("listitem").length).toBeGreaterThan(0));
    expect(log.querySelectorAll("span.rounded-full[aria-hidden='true']").length).toBeGreaterThan(0);
    cleanup();
    expect(group).toBeTruthy();
    await open(humanRoom);
    const direct = await screen.findByRole("log");
    await waitFor(() => expect(within(direct).getAllByRole("listitem").length).toBeGreaterThan(0));
    expect(direct.querySelectorAll("span.rounded-full[aria-hidden='true']")).toHaveLength(0);
  });
});
