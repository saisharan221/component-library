// Small monochrome marks for the MCP clients: original geometry on a 16px grid, stroked in
// currentColor so they follow the theme. Inline on purpose (no image URLs for the CSP to block), and
// abstract on purpose (a hint of each tool, never a copy of its logo).
import type { McpClientId } from "../../lib/mcp-clients.ts";

const MARKS: Record<McpClientId, string> = {
  // A globe: any client, anywhere.
  url: "M8 2.25a5.75 5.75 0 1 0 0 11.5 5.75 5.75 0 0 0 0-11.5ZM2.25 8h11.5M8 2.25c1.55 1.6 2.3 3.5 2.3 5.75S9.55 12.15 8 13.75M8 2.25C6.45 3.85 5.7 5.75 5.7 8s.75 4.15 2.3 5.75",
  // An isometric block with one lit face.
  cursor: "M8 1.75 13.5 4.9v6.2L8 14.25 2.5 11.1V4.9L8 1.75ZM2.5 4.9 8 8.05l5.5-3.15M8 8.05v6.2",
  // A soft eight-ray burst.
  "claude-code": "M8 2v12M2 8h12M3.75 3.75l8.5 8.5M12.25 3.75l-8.5 8.5",
  // A window with the burst inside.
  "claude-desktop":
    "M2.75 3h10.5c.4 0 .75.35.75.75v8.5c0 .4-.35.75-.75.75H2.75a.75.75 0 0 1-.75-.75v-8.5c0-.4.35-.75.75-.75ZM2 5.75h12M8 7.75v3.5M6.25 9.5h3.5",
  // A prompt in a rounded square.
  codex:
    "M3.25 2.25h9.5c.55 0 1 .45 1 1v9.5c0 .55-.45 1-1 1h-9.5c-.55 0-1-.45-1-1v-9.5c0-.55.45-1 1-1ZM5.25 6l2 2-2 2M8.75 10.25h2.25",
  // A folded ribbon.
  vscode: "M11 2.25 13.75 3.5v9L11 13.75V2.25L4.25 9.25 2.25 7.75M11 13.75 4.25 6.75 2.25 8.25",
  // Two swells.
  windsurf: "M2 6.25c2-2 4 2 6 0s4-2 6 0M2 10.25c2-2 4 2 6 0s4-2 6 0",
  // A page with a folded corner and two rules.
  agents: "M4 1.75h5.75l2.5 2.5v10H4V1.75ZM9.75 1.75v2.5h2.5M6 8h4.25M6 10.75h3",
};

export function ClientMark({
  id,
  size = 14,
  className,
}: {
  id: McpClientId;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d={MARKS[id]} />
    </svg>
  );
}
