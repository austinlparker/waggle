import { useEffect, useState } from "react";
import type { MonitorMessage, WsMessage } from "@waggle/shared";

const MAX_CLIENT_MESSAGES = 50;

export function useMonitor(subscribe: (cb: (msg: WsMessage) => void) => () => void) {
  const [messages, setMessages] = useState<MonitorMessage[]>([]);

  useEffect(() => {
    // Fetch existing messages
    fetch("/api/monitor/messages")
      .then((r) => r.json())
      .then((msgs: MonitorMessage[]) => setMessages(msgs.slice(-MAX_CLIENT_MESSAGES)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    return subscribe((msg) => {
      if (msg.type === "monitor:message") {
        setMessages((prev) => {
          const next = [...prev, msg.message];
          return next.length > MAX_CLIENT_MESSAGES ? next.slice(-MAX_CLIENT_MESSAGES) : next;
        });
      }
    });
  }, [subscribe]);

  return { messages };
}
