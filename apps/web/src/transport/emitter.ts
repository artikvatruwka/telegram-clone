import type { TransportEvents } from "./types";

export function createEmitter() {
  const listeners = new Set<Partial<TransportEvents>>();
  return {
    add(l: Partial<TransportEvents>) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    emit<K extends keyof TransportEvents>(name: K, ...args: Parameters<TransportEvents[K]>) {
      for (const l of listeners) {
        (l[name] as ((...a: typeof args) => void) | undefined)?.(...args);
      }
    },
    get size() {
      return listeners.size;
    },
  };
}
