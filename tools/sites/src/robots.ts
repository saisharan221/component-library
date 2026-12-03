// A small robots.txt reader (RFC 9309): groups by user-agent, longest matching rule wins, Allow
// wins a tie, `*` and `$` wildcards. Capture refuses any page that robots.txt disallows for our
// user agent or for `*`.

export interface RobotsRule {
  allow: boolean;
  pattern: string;
}

export interface RobotsGroup {
  agents: string[];
  rules: RobotsRule[];
  crawlDelay: number | null;
}

export function parseRobots(text: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [], crawlDelay: null };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === "allow" || key === "disallow") {
      // An empty Disallow allows everything; it adds no rule.
      if (value) current.rules.push({ allow: key === "allow", pattern: value });
    } else if (key === "crawl-delay") {
      const n = Number(value);
      if (Number.isFinite(n) && n >= 0) current.crawlDelay = n;
    }
  }
  return groups;
}

function patternToRegExp(pattern: string): RegExp {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

/** The groups that apply to `agent`: its own group if named, else the `*` group. */
export function groupsFor(groups: readonly RobotsGroup[], agent: string): RobotsGroup[] {
  const name = agent.toLowerCase();
  const own = groups.filter((g) => g.agents.some((a) => a !== "*" && name.includes(a)));
  return own.length ? own : groups.filter((g) => g.agents.includes("*"));
}

/** Whether `agent` may fetch `pathAndQuery` (e.g. `/d/abc?orgId=1`). */
export function isAllowed(
  groups: readonly RobotsGroup[],
  agent: string,
  pathAndQuery: string,
): boolean {
  const rules = groupsFor(groups, agent).flatMap((g) => g.rules);
  let best: RobotsRule | null = null;
  for (const rule of rules) {
    if (!patternToRegExp(rule.pattern).test(pathAndQuery)) continue;
    if (
      !best ||
      rule.pattern.length > best.pattern.length ||
      (rule.pattern.length === best.pattern.length && rule.allow && !best.allow)
    ) {
      best = rule;
    }
  }
  return best ? best.allow : true;
}

export function crawlDelayFor(groups: readonly RobotsGroup[], agent: string): number | null {
  const delays = groupsFor(groups, agent)
    .map((g) => g.crawlDelay)
    .filter((d): d is number => d !== null);
  return delays.length ? Math.max(...delays) : null;
}

/**
 * Allowed for our own token AND for `*`: we never rely on a rule that only names another bot.
 */
export function allowedForCapture(
  groups: readonly RobotsGroup[],
  agentToken: string,
  url: string,
): boolean {
  const u = new URL(url);
  const target = `${u.pathname}${u.search}`;
  return isAllowed(groups, agentToken, target) && isAllowed(groups, "*", target);
}
