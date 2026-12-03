import { create } from "zustand";
import type { ConnectionStatus } from "../transport";

type ConnectionState = {
  transport: ConnectionStatus;
  browserOnline: boolean;
  setTransport: (status: ConnectionStatus) => void;
  setBrowserOnline: (online: boolean) => void;
};

export const useConnectionStore = create<ConnectionState>()((set) => ({
  transport: "connecting",
  browserOnline: true,
  setTransport: (transport) => set({ transport }),
  setBrowserOnline: (browserOnline) => set({ browserOnline }),
}));

export function selectConnection(state: ConnectionState): ConnectionStatus {
  return state.browserOnline ? state.transport : "offline";
}
