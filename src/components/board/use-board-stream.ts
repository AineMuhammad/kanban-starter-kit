"use client";

import { useEffect, useState } from "react";
import type { StreamedEvent } from "@/lib/board/types";
import type { BoardStore } from "./store";

export type StreamStatus = "connecting" | "live" | "reconnecting";

/**
 * Subscribes to the board's Server-Sent Events stream. The browser reconnects
 * on its own and resumes from the last event id, so no update is missed; after
 * an outage we also resync, in case events arrived while we were offline.
 */
export function useBoardStream(store: BoardStore): StreamStatus {
  const [status, setStatus] = useState<StreamStatus>("connecting");
  const boardId = store.getState().board.id;

  useEffect(() => {
    let source: EventSource | null = null;
    let disposed = false;
    let wasDown = false;
    let retry: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      source = new EventSource(`/api/boards/${boardId}/events?cursor=${store.getState().cursor}`);
      source.onopen = () => {
        setStatus("live");
        if (wasDown) void store.resync();
        wasDown = false;
      };
      source.onmessage = (message) => {
        store.applyEvents([JSON.parse(message.data) as StreamedEvent]);
      };
      source.addEventListener("revoked", () => {
        source?.close();
        store.update((state) => ({ ...state, gone: true }));
      });
      source.onerror = () => {
        wasDown = true;
        setStatus("reconnecting");
        // A CLOSED source means the server refused the stream (signed out, removed, deleted).
        if (source?.readyState === EventSource.CLOSED) {
          source.close();
          void store.resync().then((accessible) => {
            if (accessible && !disposed) retry = setTimeout(connect, 3000);
          });
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      clearTimeout(retry);
      source?.close();
    };
  }, [boardId, store]);

  return status;
}
