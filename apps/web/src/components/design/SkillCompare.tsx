// What Kesai adds to a design skill. Stated about the kind of tool, not about named products, so
// every cell stays true: a skill is instructions in the agent's context; Kesai is a server the
// agent calls, which is what lets it carry data (screens, specs, components) and measure a page.
import { CHECK_COUNT, PATTERNS } from "@cc/core/design-playbook";

export function SkillCompare({ total }: { total: number }) {
  const rows: [string, string, string][] = [
    [
      "Where the taste comes from",
      `Shipped product screens${total ? ` (${total} so far)` : ""}, with reviewed notes and measured specs`,
      "Rules and examples written into the skill",
    ],
    [
      "Components",
      "Parts of each reference matched to installable components, compared by size and licence",
      "The project's own, or written from scratch",
    ],
    [
      "Checking the result",
      `${CHECK_COUNT} measured checks on the rendered page, at each viewport and theme`,
      "Depends on the skill; often the agent reviews its own work against the rules",
    ],
    [
      "Against the references",
      "Flags drift from the references' type sizes, spacing, radius and accent count",
      "No measured reference to compare with",
    ],
    [
      "Screens covered",
      `${PATTERNS.length} patterns, from dashboards, tables and settings to pricing and onboarding`,
      "Depends on the skill",
    ],
    [
      "Updates",
      "On the server: every connected agent gets a change when it merges",
      "Reinstall or pull the new version",
    ],
  ];
  return (
    <section className="frame py-16 md:py-24" aria-labelledby="compare-title">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
        <h2 id="compare-title" className="section-title max-w-[16ch] text-fg">
          Use it with your design skill
        </h2>
        <p className="max-w-xl text-lg leading-relaxed text-fg-muted">
          Anthropic's frontend-design, Impeccable and taste-skill put good rules in the agent's
          context. Kesai is a server the agent calls, so it brings what a rules file can't hold:
          real screens, their measurements and a browser check. Run both.
        </p>
      </div>
      {/* A table on wide screens; on narrow ones each row stacks, labelled. */}
      <table className="mt-12 w-full text-left text-base">
        <thead className="max-md:sr-only">
          <tr className="text-meta text-fg-muted">
            <th scope="col" className="w-1/4 pb-3 font-medium">
              <span className="sr-only">Aspect</span>
            </th>
            <th scope="col" className="pb-3 font-medium">
              Kesai MCP
            </th>
            <th scope="col" className="pb-3 font-medium">
              A design skill
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([aspect, kesai, skill]) => (
            <tr
              key={aspect}
              className="border-t border-line align-top max-md:grid max-md:gap-3 max-md:py-5"
            >
              <th scope="row" className="py-4 pr-6 font-medium text-fg max-md:p-0">
                {aspect}
              </th>
              <td className="py-4 pr-6 leading-relaxed text-fg max-md:p-0">
                <span className="block text-meta text-fg-muted md:hidden">Kesai MCP</span>
                {kesai}
              </td>
              <td className="py-4 leading-relaxed text-fg-muted max-md:p-0">
                <span className="block text-meta md:hidden">A design skill</span>
                {skill}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
