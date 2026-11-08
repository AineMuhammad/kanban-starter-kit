"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CardDetail } from "@/lib/board/types";

type DetailState =
  { status: "loading" } | { status: "error"; message: string } | { status: "ready"; detail: CardDetail };

/**
 * Loads a card's full detail and reloads it whenever the card's version
 * changes, which happens on every edit by anyone (delivered by the live stream).
 */
export function useCardDetail(cardId: string, version: number | undefined) {
  const [state, setState] = useState<DetailState>({ status: "loading" });
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    try {
      const response = await fetch(`/api/cards/${cardId}`, {
        signal: abort.signal,
        cache: "no-store",
      });
      const body = await response.json();
      if (!response.ok)
        return setState({
          status: "error",
          message: body.error ?? "Could not load this card.",
        });
      setState({ status: "ready", detail: body as CardDetail });
    } catch (error) {
      if ((error as Error).name !== "AbortError") setState({ status: "error", message: "Could not load this card." });
    }
  }, [cardId]);

  useEffect(() => {
    if (version === undefined) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetching keyed on the live version
    void load();
    return () => controller.current?.abort();
  }, [load, version]);

  /** Lets child editors patch the detail optimistically. */
  const patch = useCallback((fn: (detail: CardDetail) => CardDetail) => {
    setState((current) => (current.status === "ready" ? { status: "ready", detail: fn(current.detail) } : current));
  }, []);

  return { state, reload: load, patch };
}
