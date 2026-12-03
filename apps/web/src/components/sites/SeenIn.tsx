import { Link } from "@tanstack/react-router";
import type { SeenInPart } from "../../lib/sites.server.ts";
import { CropStage } from "./Crop.tsx";
import { SiteLogo } from "./SiteLogo.tsx";

/** "Seen in real products": real parts of this type, each linking straight to the part. */
export function SeenIn({ parts, typeLabel }: { parts: readonly SeenInPart[]; typeLabel: string }) {
  if (!parts.length) return null;
  return (
    <section
      aria-labelledby="seen-in"
      className="frame mt-20 grid gap-x-12 gap-y-6 md:grid-cols-[14rem_1fr]"
    >
      <div>
        <h2 id="seen-in" className="text-xl font-semibold tracking-[-0.025em]">
          Seen in real products
        </h2>
        <Link
          to="/sites"
          search={{}}
          className="mt-2 inline-block text-meta text-fg-muted hover:text-fg"
        >
          All sites
        </Link>
      </div>
      <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">
        {parts.map((p) => (
          <li key={`${p.site}/${p.key}`} className="min-w-0">
            <Link
              to="/sites/$slug"
              params={{ slug: p.site }}
              search={{ part: p.key }}
              className="group flex flex-col gap-3 rounded-card outline-none"
            >
              <CropStage
                crop={p.crop}
                alt={`${typeLabel} in ${p.siteName}: ${p.label}`}
                pad="p-4"
                className="aspect-[4/3] shadow-tile transition-shadow duration-200 group-hover:shadow-lift group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-fg"
              />
              <span className="min-w-0 px-1">
                <span className="flex min-w-0 items-center gap-2">
                  <SiteLogo name={p.siteName} logo={p.siteLogo} size={16} />
                  <span className="truncate text-ui font-medium text-fg">{p.siteName}</span>
                </span>
                <span className="block truncate text-meta text-fg-subtle">{p.label}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
