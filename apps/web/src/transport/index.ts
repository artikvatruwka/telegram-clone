import { LiveTransport } from "./live";
import { MockTransport } from "./mock";
import type { Transport } from "./types";

let instance: Transport | undefined;

export function getTransport(): Transport {
  instance ??=
    process.env.NEXT_PUBLIC_TRANSPORT === "live"
      ? new LiveTransport({
          messagingUrl: process.env.NEXT_PUBLIC_MESSAGING_URL ?? "http://localhost:4000",
        })
      : new MockTransport();
  return instance;
}

export function setTransport(transport: Transport | undefined) {
  instance = transport;
}

export function getMockTransport(): MockTransport | undefined {
  const transport = getTransport();
  return transport instanceof MockTransport ? transport : undefined;
}

export type { ConnectionStatus, SyncRoom, Transport, TransportEvents } from "./types";
