import { useEffect, useRef, useCallback, useState } from "react";
import type { WsMessage } from "@waggle/shared";
import { WS_RECONNECT_BASE, WS_RECONNECT_MAX } from "@waggle/shared";

type WsCallback = (msg: WsMessage) => void;

export function useWebSocket() {
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const subscribersRef = useRef<Set<WsCallback>>(new Set());
  const retryRef = useRef(WS_RECONNECT_BASE);

  const connect = useCallback(() => {
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      retryRef.current = WS_RECONNECT_BASE;
    };

    ws.onmessage = (event) => {
      try {
        const msg: WsMessage = JSON.parse(event.data);
        for (const cb of subscribersRef.current) {
          cb(msg);
        }
      } catch {
        // ignore malformed messages
      }
    };

    ws.onclose = () => {
      setConnected(false);
      wsRef.current = null;
      const delay = retryRef.current;
      retryRef.current = Math.min(delay * 2, WS_RECONNECT_MAX);
      setTimeout(connect, delay);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, []);

  useEffect(() => {
    connect();
    return () => {
      wsRef.current?.close();
    };
  }, [connect]);

  const subscribe = useCallback((cb: WsCallback) => {
    subscribersRef.current.add(cb);
    return () => {
      subscribersRef.current.delete(cb);
    };
  }, []);

  return { subscribe, connected };
}
