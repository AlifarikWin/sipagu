import { useEffect, useRef } from "react";
import { onEvent } from "./socket";

/** Mendengarkan event WebSocket selama komponen tampil. */
export function useSocketEvent(event, handler) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => onEvent(event, (p) => ref.current(p)), [event]);
}
