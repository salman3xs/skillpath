// robots.txt matching, following RFC 9309.

interface Rule {
  allow: boolean;
  path: string;
}

function rulesFor(robots: string, agent: string): Rule[] {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let open = false; // still reading the user-agent lines that start a group
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.split("#")[0]!.trim();
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === "user-agent") {
      if (!open) groups.push({ agents: [], rules: [] });
      groups.at(-1)!.agents.push(value.toLowerCase());
      open = true;
    } else if (field === "allow" || field === "disallow") {
      open = false;
      if (value) groups.at(-1)?.rules.push({ allow: field === "allow", path: value });
    }
  }
  const own = groups.filter((g) => g.agents.includes(agent.toLowerCase()));
  const chosen = own.length ? own : groups.filter((g) => g.agents.includes("*"));
  return chosen.flatMap((g) => g.rules);
}

function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`).test(path);
}

/** The longest matching rule wins; a tie goes to allow. No matching rule means allowed. */
export function isAllowed(robots: string, agent: string, path: string): boolean {
  let best: Rule | undefined;
  for (const rule of rulesFor(robots, agent)) {
    if (!matches(rule.path, path)) continue;
    const longer = !best || rule.path.length > best.path.length;
    if (longer || (rule.path.length === best!.path.length && rule.allow)) best = rule;
  }
  return best?.allow ?? true;
}
