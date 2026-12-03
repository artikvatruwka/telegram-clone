import { create } from "zustand";

export const TYPING_MS = 3000;

type UiState = {
  pendingRoomId: string | null;
  drafts: Record<string, string>;
  typing: Record<string, Record<string, number>>;
  setPendingRoomId: (roomId: string | null) => void;
  setDraft: (roomId: string, text: string) => void;
  setTyping: (roomId: string, userId: string, now: number) => void;
  clearTyping: (roomId: string, userId: string) => void;
  pruneTyping: (now: number) => void;
};

export const useUiStore = create<UiState>()((set) => ({
  pendingRoomId: null,
  drafts: {},
  typing: {},
  setPendingRoomId: (pendingRoomId) => set({ pendingRoomId }),
  setDraft: (roomId, text) => set((state) => ({ drafts: { ...state.drafts, [roomId]: text } })),
  setTyping: (roomId, userId, now) =>
    set((state) => ({
      typing: { ...state.typing, [roomId]: { ...state.typing[roomId], [userId]: now + TYPING_MS } },
    })),
  clearTyping: (roomId, userId) =>
    set((state) => {
      const room = state.typing[roomId];
      if (!room || !(userId in room)) return state;
      const rest = Object.fromEntries(Object.entries(room).filter(([id]) => id !== userId));
      return { typing: { ...state.typing, [roomId]: rest } };
    }),
  pruneTyping: (now) =>
    set((state) => {
      let changed = false;
      const typing: UiState["typing"] = {};
      for (const [roomId, users] of Object.entries(state.typing)) {
        const alive = Object.fromEntries(Object.entries(users).filter(([, until]) => until > now));
        if (Object.keys(alive).length !== Object.keys(users).length) changed = true;
        typing[roomId] = alive;
      }
      return changed ? { typing } : state;
    }),
}));
