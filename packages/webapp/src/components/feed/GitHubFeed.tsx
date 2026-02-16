import type { GitHubEvent } from "@waggle/shared";

interface GitHubFeedProps {
  events: GitHubEvent[];
}

const typeIcons: Record<string, string> = {
  pr_opened: "PR",
  pr_merged: "MG",
  pr_closed: "CL",
  issue_opened: "IS",
  issue_closed: "IC",
  push: "PU",
  comment: "CM",
};

const typeColors: Record<string, string> = {
  pr_opened: "var(--accent-emerald)",
  pr_merged: "var(--accent-purple)",
  pr_closed: "var(--accent-red)",
  issue_opened: "var(--accent-blue)",
  issue_closed: "var(--accent-blue)",
  push: "var(--accent-amber)",
  comment: "var(--text-muted)",
};

export function GitHubFeed({ events }: GitHubFeedProps) {
  return (
    <div className="panel" style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <div className="panel-header">GitHub Activity</div>
      <div style={{ flex: 1, overflowY: "auto" }}>
        {events.length === 0 ? (
          <div style={{ color: "var(--text-dim)", fontSize: 11, padding: "8px 0" }}>
            No activity yet
          </div>
        ) : (
          events.map((evt) => (
            <div
              key={evt.id}
              style={{
                display: "flex",
                gap: 8,
                padding: "6px 0",
                borderBottom: "1px solid var(--border)",
              }}
            >
              <span
                className="badge"
                style={{
                  background: (typeColors[evt.type] || "var(--text-muted)") + "22",
                  color: typeColors[evt.type] || "var(--text-muted)",
                  flexShrink: 0,
                }}
              >
                {typeIcons[evt.type] || "??"}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {evt.title}
                </div>
                <div style={{ fontSize: 10, color: "var(--text-dim)" }}>{evt.author}</div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
