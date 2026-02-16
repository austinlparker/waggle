import { useEffect, useState } from "react";
import type { GitHubEvent, WsMessage } from "@waggle/shared";

const MAX_CLIENT_EVENTS = 50;

export function useGitHub(subscribe: (cb: (msg: WsMessage) => void) => () => void) {
  const [events, setEvents] = useState<GitHubEvent[]>([]);

  useEffect(() => {
    fetch("/api/github/events")
      .then((r) => r.json())
      .then((evts: GitHubEvent[]) => setEvents(evts.slice(-MAX_CLIENT_EVENTS)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    return subscribe((msg) => {
      if (msg.type === "github:event") {
        setEvents((prev) => {
          const next = [...prev, msg.event];
          return next.length > MAX_CLIENT_EVENTS ? next.slice(-MAX_CLIENT_EVENTS) : next;
        });
      }
    });
  }, [subscribe]);

  return { events };
}
